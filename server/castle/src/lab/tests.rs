use super::*;
use axum::{body::Body, http::Request as HttpRequest};
use tower::ServiceExt;

async fn apply(room: &Room, cmd: Command) -> Reply {
    let (tx, rx) = oneshot::channel();
    room.commands.send((cmd, tx)).await.unwrap();
    rx.await.unwrap()
}

#[tokio::test(start_paused = true)]
async fn fixed_step_pause_and_no_catch_up() {
    let a = Room::new("a", "a".repeat(64));
    let b = Room::new("b", "b".repeat(64));
    tokio::task::yield_now().await;
    for tick in 1..=10 {
        tokio::time::advance(STEP).await;
        tokio::task::yield_now().await;
        assert_eq!(a.snapshots.borrow().tick, tick);
    }
    let paused = apply(&a, Command::Pause {}).await.unwrap();
    assert_eq!(paused.elapsed_ms, 1000);
    tokio::time::advance(Duration::from_secs(60)).await;
    tokio::task::yield_now().await;
    assert_eq!(*a.snapshots.borrow(), paused);
    assert!(b.snapshots.borrow().tick > paused.tick);
    for count in [0, 2, 11, 255] {
        assert!(apply(&a, Command::Step { count }).await.is_err());
    }
    assert_eq!(
        apply(&a, Command::Step { count: 1 }).await.unwrap().tick,
        11
    );
    assert_eq!(
        apply(&a, Command::Step { count: 10 }).await.unwrap().tick,
        21
    );
    assert_eq!(apply(&a, Command::Resume {}).await.unwrap().tick, 21);
    assert!(apply(&a, Command::Step { count: 1 }).await.is_err());
    tokio::time::advance(STEP - Duration::from_millis(1)).await;
    tokio::task::yield_now().await;
    assert_eq!(a.snapshots.borrow().tick, 21);
    tokio::time::advance(Duration::from_millis(1)).await;
    tokio::task::yield_now().await;
    assert_eq!(a.snapshots.borrow().tick, 22);
}

#[tokio::test]
async fn missing_or_reused_keys_fail_closed() {
    assert!(routes([String::new(), String::new()]).is_err());
    assert!(routes(["a".repeat(64), "a".repeat(64)]).is_err());
    assert!(routes(["a".repeat(63), "b".repeat(64)]).is_err());
}

#[tokio::test(start_paused = true)]
async fn speed_changes_period_but_not_tick_size() {
    let a = Room::new("a", "a".repeat(64));
    for (factor, ms) in [(0.25, 400), (0.5, 200), (1.0, 100), (2.0, 50), (4.0, 25)] {
        let before = apply(&a, Command::Pause {}).await.unwrap();
        let changed = apply(&a, Command::Speed { factor }).await.unwrap();
        assert_eq!(changed.speed, factor);
        assert_eq!(changed.revision, before.revision + 1);
        assert!(changed.paused);
        tokio::time::advance(Duration::from_secs(1)).await;
        tokio::task::yield_now().await;
        assert_eq!(*a.snapshots.borrow(), changed);
        let resumed = apply(&a, Command::Resume {}).await.unwrap();
        tokio::time::advance(Duration::from_millis(ms - 1)).await;
        tokio::task::yield_now().await;
        assert_eq!(*a.snapshots.borrow(), resumed);
        tokio::time::advance(Duration::from_millis(1)).await;
        tokio::task::yield_now().await;
        let tick = *a.snapshots.borrow();
        assert_eq!(tick.revision, resumed.revision + 1);
        assert_eq!(tick.elapsed_ms, before.elapsed_ms + 100);
    }
}

#[tokio::test(start_paused = true)]
async fn invalid_speed_does_not_change_snapshot() {
    let a = Room::new("a", "a".repeat(64));
    let before = apply(&a, Command::Pause {}).await.unwrap();
    for factor in [0.0, -1.0, 0.125, 1.5, 8.0, f64::NAN, f64::INFINITY] {
        assert_eq!(
            apply(&a, Command::Speed { factor }).await,
            Err((StatusCode::UNPROCESSABLE_ENTITY, "invalid_speed"))
        );
    }
    assert_eq!(*a.snapshots.borrow(), before);
}

#[tokio::test(start_paused = true)]
async fn restart_preserves_revision_and_isolates_rooms() {
    let a = Room::new("a", "a".repeat(64));
    let b = Room::new("b", "b".repeat(64));
    let other = apply(&b, Command::Pause {}).await.unwrap();
    let speed = apply(&a, Command::Speed { factor: 4.0 }).await.unwrap();
    assert!(!speed.paused);
    tokio::time::advance(Duration::from_millis(25)).await;
    tokio::task::yield_now().await;
    let before = *a.snapshots.borrow();
    assert_eq!(before.tick, 1);
    let reset = apply(&a, Command::Restart {}).await.unwrap();
    assert_eq!(reset.revision, before.revision + 1);
    assert!(reset.paused);
    assert_eq!(reset.speed, 1.0);
    assert_eq!((reset.tick, reset.elapsed_ms, reset.calc_ns), (0, 0, 0));
    tokio::time::advance(Duration::from_secs(1)).await;
    tokio::task::yield_now().await;
    assert_eq!(*a.snapshots.borrow(), reset);
    assert_eq!(*b.snapshots.borrow(), other);
}

#[tokio::test(start_paused = true)]
async fn queue_depth_counts_remaining_commands() {
    let a = Room::new("a", "a".repeat(64));
    let (pause_tx, pause_rx) = oneshot::channel();
    let (step_tx, step_rx) = oneshot::channel();
    a.commands.try_send((Command::Pause {}, pause_tx)).unwrap();
    a.commands
        .try_send((Command::Step { count: 10 }, step_tx))
        .unwrap();
    assert_eq!(pause_rx.await.unwrap().unwrap().queued, 1);
    let end = step_rx.await.unwrap().unwrap();
    assert_eq!((end.queued, end.tick), (0, 10));
}

#[tokio::test]
async fn only_the_matching_controller_can_pause() {
    let app = routes(["a".repeat(64), "b".repeat(64)]).unwrap();
    for (room, key, expected) in [
        ("a", "", 403),
        ("a", "b", 403),
        ("b", "a", 403),
        ("c", "a", 404),
        ("a", "a", 200),
    ] {
        let mut request = HttpRequest::post(format!("/lab/{room}/control?debug=1"))
            .header("content-type", "application/json");
        if !key.is_empty() {
            request = request.header("authorization", format!("Bearer {}", key.repeat(64)));
        }
        let response = app
            .clone()
            .oneshot(request.body(Body::from(r#"{"op":"pause"}"#)).unwrap())
            .await
            .unwrap();
        assert_eq!(response.status(), expected);
    }
}

#[test]
fn rejects_unknown_commands_and_extra_fields() {
    for raw in [
        r#"{"op":"restore"}"#,
        r#"{"op":"step","count":-1}"#,
        r#"{"op":"pause","room":"b"}"#,
    ] {
        assert!(serde_json::from_str::<Command>(raw).is_err());
    }
}
