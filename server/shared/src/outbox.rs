//! Очередь исходящих одного подключения.
//!
//! Ограничена и числом сообщений, и байтами: игрок, который не успевает читать, не занимает память сервера.
//! Очередь переполнилась — подключение обрывается сразу, даже если писатель завис на отправке;
//! игра на той стороне подключится заново.

use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Duration;

use axum::extract::ws::Message;
use futures_util::{Sink, SinkExt};
use tokio::sync::{mpsc, watch};
use tokio::task::JoinHandle;

pub const MAX_MESSAGES: usize = 512;
/// Одно сообщение — до 64 КБ, обычный снимок игры — единицы килобайт.
pub const MAX_BYTES: usize = 1024 * 1024;
/// Сколько ждать писателя после ухода игрока: он может стоять на отправке в мёртвое соединение.
const WRITER_WAIT: Duration = Duration::from_secs(5);

/// Сообщение не принято: очередь переполнена или подключение уже закрыто.
#[derive(Debug, PartialEq, Eq)]
pub struct Refused;

struct State {
    bytes: AtomicUsize,
    max_bytes: usize,
    overflow: watch::Sender<bool>,
}

impl State {
    async fn overflowed(&self) {
        // Ошибка невозможна: отправитель живёт в самом State.
        let _ = self.overflow.subscribe().wait_for(|full| *full).await;
    }
}

/// Сторона, которая пишет в очередь. Копии ведут в одно подключение.
#[derive(Clone)]
pub struct Outbox {
    queue: mpsc::Sender<Message>,
    state: Arc<State>,
}

/// Сторона, которая отправляет очередь игроку.
pub struct Inbox {
    queue: mpsc::Receiver<Message>,
    state: Arc<State>,
}

/// Очередь с обычными ограничениями.
pub fn channel() -> (Outbox, Inbox) {
    with_limits(MAX_MESSAGES, MAX_BYTES)
}

pub fn with_limits(max_messages: usize, max_bytes: usize) -> (Outbox, Inbox) {
    let (tx, rx) = mpsc::channel(max_messages);
    let state = Arc::new(State { bytes: AtomicUsize::new(0), max_bytes, overflow: watch::Sender::new(false) });
    (Outbox { queue: tx, state: state.clone() }, Inbox { queue: rx, state })
}

fn size(message: &Message) -> usize {
    match message {
        Message::Text(text) => text.len(),
        Message::Binary(bytes) | Message::Ping(bytes) | Message::Pong(bytes) => bytes.len(),
        Message::Close(_) => 0,
    }
}

impl Outbox {
    /// Очередь, которую никто не читает: место игрока, у которого оборвалась связь.
    pub fn closed() -> Self {
        with_limits(1, 0).0
    }

    /// Поставить в очередь. Не поместилось — подключение обрывается, и больше оно ничего не принимает.
    pub fn try_send(&self, message: Message) -> Result<(), Refused> {
        if *self.state.overflow.borrow() {
            return Err(Refused);
        }
        let size = size(&message);
        let waiting = self.state.bytes.fetch_add(size, Ordering::Relaxed);
        // Одно сообщение проходит всегда, каким бы большим ни было.
        let fits = waiting == 0 || waiting + size <= self.state.max_bytes;
        let sent = if fits { self.queue.try_send(message) } else { Err(mpsc::error::TrySendError::Full(message)) };
        sent.map_err(|error| {
            self.state.bytes.fetch_sub(size, Ordering::Relaxed);
            if matches!(error, mpsc::error::TrySendError::Full(_)) {
                self.state.overflow.send_replace(true);
            }
            Refused
        })
    }

    /// Писатель закончил работу: отправлять больше некому.
    pub fn is_closed(&self) -> bool {
        self.queue.is_closed()
    }

    /// Ждёт переполнения: тот, кто читает подключение, по нему заканчивает работу.
    pub async fn overflowed(&self) {
        self.state.overflowed().await;
    }
}

impl Inbox {
    pub async fn recv(&mut self) -> Option<Message> {
        let message = self.queue.recv().await?;
        self.taken(&message);
        Some(message)
    }

    pub fn try_recv(&mut self) -> Result<Message, mpsc::error::TryRecvError> {
        let message = self.queue.try_recv()?;
        self.taken(&message);
        Ok(message)
    }

    fn taken(&self, message: &Message) {
        self.state.bytes.fetch_sub(size(message), Ordering::Relaxed);
    }

    /// Писатель: отправляет очередь, пока подключение живо. После Close — заканчивает.
    /// ping — как часто слать пинг, чтобы прокси и мобильные сети не рвали тишину; None — не слать.
    pub async fn write_to<S: Sink<Message> + Unpin>(mut self, mut sink: S, ping: Option<Duration>) {
        let state = self.state.clone();
        let write = async {
            // Без пинга — такой редкий, что его не будет.
            let mut ping = tokio::time::interval(ping.unwrap_or(Duration::from_secs(u64::from(u32::MAX))));
            ping.tick().await;
            loop {
                let message = tokio::select! {
                    message = self.recv() => match message { Some(message) => message, None => break },
                    _ = ping.tick() => Message::Ping(Vec::new().into()),
                };
                let close = matches!(message, Message::Close(_));
                if sink.send(message).await.is_err() || close {
                    break;
                }
            }
        };
        tokio::select! {
            () = write => {}
            () = state.overflowed() => {}
        }
    }
}

/// Дождаться писателя, когда игрок ушёл. Завис на мёртвом соединении — остановить.
pub async fn finish(mut writer: JoinHandle<()>) {
    if tokio::time::timeout(WRITER_WAIT, &mut writer).await.is_err() {
        writer.abort();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn text(length: usize) -> Message {
        Message::Text("x".repeat(length).into())
    }

    /// Соединение, в которое ничего не уходит: сеть игрока встала.
    fn stuck() -> impl Sink<Message, Error = ()> + Unpin {
        Box::pin(futures_util::sink::unfold((), |(), _: Message| std::future::pending::<Result<(), ()>>()))
    }

    #[test]
    fn bytes_are_limited() {
        let (outbox, mut inbox) = with_limits(100, 1000);
        assert!(outbox.try_send(text(600)).is_ok());
        assert!(outbox.try_send(text(400)).is_ok(), "ровно до предела — можно");
        inbox.try_recv().unwrap();
        assert!(outbox.try_send(text(600)).is_ok(), "отправленное место освобождает");
        assert_eq!(outbox.try_send(text(1)), Err(Refused));
        inbox.try_recv().unwrap();
        assert_eq!(outbox.try_send(text(1)), Err(Refused), "после переполнения очередь не оживает: часть сообщений уже потеряна");
    }

    #[test]
    fn messages_are_limited() {
        let (outbox, _inbox) = with_limits(2, 1000);
        assert!(outbox.try_send(text(1)).is_ok() && outbox.try_send(text(1)).is_ok());
        assert_eq!(outbox.try_send(text(1)), Err(Refused));
    }

    #[test]
    fn one_big_message_passes() {
        let (outbox, _inbox) = with_limits(10, 100);
        assert!(outbox.try_send(text(5000)).is_ok());
        assert_eq!(outbox.try_send(text(1)), Err(Refused));
    }

    #[test]
    fn closed_outbox_refuses() {
        assert!(Outbox::closed().try_send(text(1)).is_err());
    }

    #[tokio::test]
    async fn overflow_stops_a_stuck_writer() {
        let (outbox, inbox) = with_limits(4, 1000);
        let writer = tokio::spawn(inbox.write_to(stuck(), None));
        while outbox.try_send(text(300)).is_ok() {
            tokio::task::yield_now().await;
        }
        tokio::time::timeout(Duration::from_secs(1), async {
            outbox.overflowed().await;
            writer.await.unwrap();
        })
        .await
        .expect("писатель завис и держит очередь");
        assert!(outbox.is_closed());
    }

    #[tokio::test]
    async fn writer_sends_in_order_and_stops_after_close() {
        let (sent, mut got) = mpsc::unbounded_channel();
        let sink = Box::pin(futures_util::sink::unfold(sent, |sent, m: Message| async move { sent.send(m).map(|()| sent) }));
        let (outbox, inbox) = channel();
        for message in [text(1), text(2), Message::Close(None), text(3)] {
            outbox.try_send(message).unwrap();
        }
        inbox.write_to(sink, Some(Duration::from_secs(60))).await;
        assert_eq!([got.recv().await, got.recv().await, got.recv().await, got.recv().await], [Some(text(1)), Some(text(2)), Some(Message::Close(None)), None]);
    }
}
