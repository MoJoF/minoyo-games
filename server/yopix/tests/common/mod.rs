//! Настоящий сервер на случайном порту и запросы к нему.
#![allow(dead_code)]   // каждому набору тестов нужна своя часть

use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;

use axum::http::StatusCode;
use serde_json::{json, Value};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use yopix_core::Limits;
use yopix_server::api::router;
use yopix_server::config::Config;
use yopix_server::projects::Projects;

pub const TOKEN: &str = "test-token-test-token-test-token";
pub const SITE: &str = "https://a.dev";

pub struct Server {
    pub addr: SocketAddr,
    pub dir: PathBuf,
    config: Config,
    task: tokio::task::JoinHandle<()>,
}

pub struct Answer {
    pub status: StatusCode,
    pub head: String,
    pub body: Vec<u8>,
}

impl Answer {
    pub fn json(&self) -> Value {
        serde_json::from_slice(&self.body).unwrap_or_else(|_| panic!("не JSON: {} {}", self.status, String::from_utf8_lossy(&self.body)))
    }

    pub fn code(&self) -> String {
        self.json()["error"]["code"].as_str().unwrap_or("нет ошибки").to_string()
    }
}

impl Server {
    pub async fn start(name: &str) -> Self {
        let dir = std::env::temp_dir().join(format!("yopix-api-{name}-{}", std::process::id()));
        if dir.exists() {
            std::fs::remove_dir_all(&dir).unwrap();
        }
        let config = Config {
            addr: ([127, 0, 0, 1], 0).into(),
            data_dir: dir.clone(),
            token: Some(TOKEN.into()),
            origins: vec![SITE.into()],
            limits: Limits { side: 256, ..Limits::default() },
            max_projects: 4,
            max_open: 2,
            max_body: 1 << 20,
            public_url: "http://localhost".into(),
        };
        let (addr, task) = Self::serve(&config).await;
        Server { addr, dir, config, task }
    }

    async fn serve(config: &Config) -> (SocketAddr, tokio::task::JoinHandle<()>) {
        let projects = Arc::new(Projects::open(config).unwrap());
        let listener = TcpListener::bind(config.addr).await.unwrap();
        let addr = listener.local_addr().unwrap();
        let service = router(config, projects).into_make_service_with_connect_info::<SocketAddr>();
        (addr, tokio::spawn(async move { axum::serve(listener, service).await.unwrap() }))
    }

    pub async fn restart(&mut self) {
        self.task.abort();
        (self.addr, self.task) = Self::serve(&self.config).await;
    }

    /// Запрос с любыми заголовками.
    pub async fn raw(&self, method: &str, path: &str, headers: &[(&str, &str)], body: &[u8]) -> Answer {
        let mut stream = TcpStream::connect(self.addr).await.unwrap();
        let mut request = format!("{method} {path} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\nContent-Length: {}\r\n", body.len());
        headers.iter().for_each(|(name, value)| request += &format!("{name}: {value}\r\n"));
        stream.write_all(format!("{request}\r\n").as_bytes()).await.unwrap();
        // Сервер вправе ответить отказом и закрыть соединение, не дочитав слишком большое тело.
        let _ = stream.write_all(body).await;
        let mut all = Vec::new();
        let _ = stream.read_to_end(&mut all).await;
        let split = all.windows(4).position(|w| w == b"\r\n\r\n").expect("нет ответа");
        let head = String::from_utf8(all[..split].to_vec()).unwrap().to_lowercase();
        let status = head.split(' ').nth(1).unwrap().parse().unwrap();
        Answer { status, head, body: all[split + 4..].to_vec() }
    }

    pub async fn ask(&self, method: &str, path: &str, body: Value) -> Answer {
        let auth = format!("Bearer {TOKEN}");
        let body = if body.is_null() { Vec::new() } else { body.to_string().into_bytes() };
        self.raw(method, &format!("/api/v1{path}"), &[("Authorization", &auth), ("Content-Type", "application/json")], &body).await
    }

    pub async fn create(&self, name: &str) -> String {
        let answer = self.ask("POST", "/projects", json!({"name": name, "width": 8, "height": 8, "palette": ["#ff0000"]})).await;
        assert_eq!(answer.status, 200, "{}", answer.json());
        answer.json()["id"].as_str().unwrap().to_string()
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        self.task.abort();
        std::fs::remove_dir_all(&self.dir).unwrap();
    }
}

