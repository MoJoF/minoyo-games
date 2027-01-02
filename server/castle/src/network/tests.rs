use super::*;
use futures_util::SinkExt;
use tokio::{
    net::{TcpListener, TcpStream},
    time::advance,
};
use tokio_tungstenite::{
    connect_async, tungstenite::Message as Frame, MaybeTlsStream, WebSocketStream,
};

type Socket = WebSocketStream<MaybeTlsStream<TcpStream>>;

async fn write(ws: &mut Socket, msg: Value) {
    ws.send(Frame::Text(msg.to_string().into())).await.unwrap();
}

async fn read(ws: &mut Socket, op: &str) -> Value {
    timeout(Duration::from_secs(8), async {
        loop {
            let frame = ws.next().await.unwrap().unwrap();
            if let Frame::Text(txt) = frame {
                let msg: Value = serde_json::from_str(&txt).unwrap();
                if msg["op"] == op {
                    return msg;
                }
                assert_eq!(msg["op"], "delta", "{msg}");
            }
        }
    })
    .await
    .unwrap()
}

#[tokio::test]
async fn two_clients_resume_after_lost_updates() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("ws://{}/castle/ws", listener.local_addr().unwrap());
    let server = tokio::spawn(async move { axum::serve(listener, router()).await.unwrap() });
    let (mut a, _) = connect_async(&url).await.unwrap();
    write(&mut a, json!({"op":"create"})).await;
    let first = read(&mut a, "welcome").await;
    let code = first["code"].as_str().unwrap();
    assert_eq!(code.len(), 6);
    assert_eq!(first["state"]["terrain"].as_str().unwrap().len(), 2304);
    assert_eq!(first["slot"], 0);
    let (mut b, _) = connect_async(&url).await.unwrap();
    write(&mut b, json!({"op":"join","code":code})).await;
    let second = read(&mut b, "welcome").await;
    assert_eq!(second["slot"], 1);
    assert_eq!(second["state"]["terrain"], first["state"]["terrain"]);
    assert_ne!(second["token"], first["token"]);
    assert!(!second
        .to_string()
        .contains(first["token"].as_str().unwrap()));
    for (request, reason) in [
        (
            json!({"op":"resume","code":code,"token":"invalid"}),
            "expired",
        ),
        (json!({"op":"join","code":code}), "full"),
        (json!({"op":"create","seed":11}), "invalid"),
    ] {
        let (mut c, _) = connect_async(&url).await.unwrap();
        write(&mut c, request).await;
        assert_eq!(read(&mut c, "error").await["reason"], reason);
    }
    for cmd in [
        json!({"op":"ready","ready":true,"slot":1}),
        json!({"op":"pause"}),
        json!({"op":"move","x":-1,"y":0}),
    ] {
        write(&mut a, cmd).await;
        assert_eq!(read(&mut a, "error").await["reason"], "invalid");
    }
    write(&mut a, json!({"op":"ready","ready":true})).await;
    write(&mut b, json!({"op":"ready","ready":true})).await;
    timeout(Duration::from_secs(9), async {
        while read(&mut b, "delta").await["patch"]["phase"] != "play" {}
    })
    .await
    .unwrap();
    // Теряем поток первого клиента, включая его очередь дельт. Второй продолжает играть.
    a.close(None).await.unwrap();
    drop(a);
    tokio::time::sleep(Duration::from_millis(200)).await;
    write(&mut b, json!({"op":"move","x":38,"y":23})).await;
    timeout(Duration::from_secs(2), async {
        while read(&mut b, "delta").await["patch"]["players"][1]["x"] != 38 {}
    })
    .await
    .unwrap();
    write(&mut b, json!({"op":"sync"})).await;
    assert_eq!(
        read(&mut b, "snapshot").await["state"]["players"][0]["online"],
        false
    );
    let (mut back, _) = connect_async(&url).await.unwrap();
    write(
        &mut back,
        json!({"op":"resume","code":code,"token":first["token"]}),
    )
    .await;
    let welcome = read(&mut back, "welcome").await;
    assert_eq!(welcome["slot"], 0);
    write(&mut b, json!({"op":"sync"})).await;
    let state = read(&mut b, "snapshot").await;
    assert_eq!(state["state"]["players"], welcome["state"]["players"]);
    assert_eq!(state["state"]["players"][0]["online"], true);
    assert_eq!(state["state"]["players"][1]["x"], 38);
    write(&mut back, json!({"op":"leave"})).await;
    timeout(Duration::from_secs(2), async {
        while read(&mut b, "delta").await["patch"]["phase"] != "ended" {}
    })
    .await
    .unwrap();
    server.abort();
}

#[tokio::test(start_paused = true)]
async fn reserved_until_deadline_and_removed() {
    let hub = Arc::new(Hub {
        rooms: Mutex::default(),
        connections: Arc::new(Semaphore::new(2)),
    });
    let (tx, _) = outbox::channel();
    let (game, slot) = enter(&hub, Hello::Create {}, 40, &tx).unwrap();
    let code = hub.rooms.lock().unwrap().keys().next().unwrap().clone();
    let token = game.lock().unwrap().seats[slot]
        .as_ref()
        .unwrap()
        .token
        .clone();
    game.lock().unwrap().disconnect(slot, 40);
    advance(Duration::from_millis(59_999)).await;
    let resume = Hello::Resume {
        code: code.clone(),
        token: token.clone(),
    };
    assert_eq!(enter(&hub, resume, 41, &tx).unwrap().1, slot);
    // Запоздалое завершение старого сокета не должно отнять место у нового.
    game.lock().unwrap().disconnect(slot, 40);
    assert!(game.lock().unwrap().connected(slot, 41));
    game.lock().unwrap().disconnect(slot, 41);
    advance(HOLD).await;
    let resume = Hello::Resume { code, token };
    assert!(matches!(enter(&hub, resume, 42, &tx), Err("expired")));
    tokio::time::sleep(STEP * 2).await;
    assert!(hub.rooms.lock().unwrap().is_empty());
}
