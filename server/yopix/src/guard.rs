//! Кого пускать: сайт, токен и частота запросов.

use std::collections::HashMap;
use std::net::{IpAddr, SocketAddr};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use axum::extract::{ConnectInfo, Request, State};
use axum::http::{header, HeaderMap, HeaderValue, Method, StatusCode};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};

use crate::Problem;

/// Неверных токенов с одного адреса за четверть часа.
const WRONG_TOKENS: (usize, Duration) = (10, Duration::from_secs(900));
/// Запросов с одного адреса за минуту: редактор шлёт по одному на каждый мазок, Claude заметно реже.
const REQUESTS: (usize, Duration) = (1200, Duration::from_secs(60));
/// Дольше обычный запрос не ждёт. Поток событий под это не попадает: он отвечает сразу.
const TIMEOUT: Duration = Duration::from_secs(60);

/// Сколько раз с адреса что-то случилось за нынешний промежуток.
#[derive(Default)]
struct Counter(HashMap<String, (Instant, usize)>);

impl Counter {
    fn count(&self, key: &str, window: Duration) -> usize {
        self.0.get(key).filter(|(since, _)| since.elapsed() < window).map_or(0, |(_, count)| *count)
    }

    fn add(&mut self, key: &str, window: Duration) {
        if self.0.len() > 10_000 {
            self.0.retain(|_, (since, _)| since.elapsed() < window);
        }
        let entry = self.0.entry(key.to_string()).or_insert((Instant::now(), 0));
        if entry.0.elapsed() >= window {
            *entry = (Instant::now(), 0);
        }
        entry.1 += 1;
    }
}

pub struct Guard {
    token: Option<String>,
    origins: Vec<String>,
    wrong: Mutex<Counter>,
    requests: Mutex<Counter>,
}

/// Сравнение без подсказки по времени, на каком знаке разошлось.
fn same(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0, |diff, (x, y)| diff | (x ^ y)) == 0
}

/// Адрес клиента: последний в X-Forwarded-For дописал наш Caddy, остальные мог придумать сам клиент.
fn client_ip(headers: &HeaderMap, addr: SocketAddr) -> String {
    let forwarded = headers.get("x-forwarded-for").and_then(|v| v.to_str().ok()).and_then(|v| v.rsplit(',').next()).map(str::trim);
    match forwarded.and_then(|ip| ip.parse().ok()).unwrap_or(addr.ip()) {
        // У одного человека IPv6 это целая сеть /64: считаем её одним адресом.
        IpAddr::V6(ip) => ip.segments()[..4].iter().map(|s| format!("{s:x}:")).collect(),
        ip => ip.to_string(),
    }
}

impl Guard {
    pub fn new(token: Option<String>, origins: Vec<String>) -> Self {
        Guard { token, origins, wrong: Mutex::default(), requests: Mutex::default() }
    }

    /// Подходит ли сайт под одно из правил: точный адрес, `*.домен` или `http://localhost:*`.
    pub fn origin_allowed(&self, origin: &str) -> bool {
        self.origins.iter().any(|rule| {
            if let Some(domain) = rule.strip_prefix("*.") {
                origin.strip_prefix("https://").and_then(|o| o.strip_suffix(domain)).is_some_and(|o| o.len() > 1 && o.ends_with('.'))
            } else if let Some(start) = rule.strip_suffix(":*") {
                origin.strip_prefix(start).and_then(|o| o.strip_prefix(':')).is_some_and(|port| !port.is_empty() && port.bytes().all(|b| b.is_ascii_digit()))
            } else {
                rule == origin
            }
        })
    }

    /// Проверяет токен из заголовка `Authorization: Bearer …`.
    fn check_token(&self, headers: &HeaderMap, ip: &str) -> Result<(), Problem> {
        let Some(right) = &self.token else {
            return Err(Problem::new(StatusCode::FORBIDDEN, "closed", "На сервере не задан YOPIX_TOKEN, доступ закрыт"));
        };
        let mut wrong = self.wrong.lock().unwrap_or_else(|e| e.into_inner());
        if wrong.count(ip, WRONG_TOKENS.1) >= WRONG_TOKENS.0 {
            return Err(Problem::new(StatusCode::TOO_MANY_REQUESTS, "too_many_attempts", "Слишком много неверных токенов. Подождите 15 минут"));
        }
        let given = headers.get(header::AUTHORIZATION).and_then(|v| v.to_str().ok()).and_then(|v| v.strip_prefix("Bearer "));
        match given {
            Some(token) if same(token.trim().as_bytes(), right.as_bytes()) => Ok(()),
            Some(_) => {
                wrong.add(ip, WRONG_TOKENS.1);
                tracing::warn!("неверный токен, адрес {ip}");
                Err(Problem::new(StatusCode::UNAUTHORIZED, "wrong_token", "Неверный токен"))
            }
            None => Err(Problem::new(StatusCode::UNAUTHORIZED, "no_token", "Нужен заголовок Authorization: Bearer <токен>")),
        }
    }

    fn check(&self, headers: &HeaderMap, addr: SocketAddr) -> Result<(), Problem> {
        let ip = client_ip(headers, addr);
        let mut requests = self.requests.lock().unwrap_or_else(|e| e.into_inner());
        if requests.count(&ip, REQUESTS.1) >= REQUESTS.0 {
            return Err(Problem::new(StatusCode::TOO_MANY_REQUESTS, "too_many_requests", "Слишком много запросов. Подождите минуту"));
        }
        requests.add(&ip, REQUESTS.1);
        drop(requests);
        self.check_token(headers, &ip)
    }
}

/// Стоит перед всеми запросами к рисункам. Отвечает на предварительные запросы браузера, проверяет сайт, частоту и токен.
pub async fn protect(State(guard): State<Arc<Guard>>, ConnectInfo(addr): ConnectInfo<SocketAddr>, request: Request, next: Next) -> Response {
    let origin = request.headers().get(header::ORIGIN).cloned();
    // Браузер всегда говорит, с какого он сайта. Чужому не поможет и верный токен.
    if origin.as_ref().is_some_and(|o| !o.to_str().is_ok_and(|o| guard.origin_allowed(o))) {
        return Problem::new(StatusCode::FORBIDDEN, "wrong_origin", "С этого сайта нельзя").into_response();
    }
    let mut response = if request.method() == Method::OPTIONS && origin.is_some() {
        StatusCode::NO_CONTENT.into_response()
    } else if let Err(problem) = guard.check(request.headers(), addr) {
        problem.into_response()
    } else {
        let waiting = tokio::time::timeout(TIMEOUT, next.run(request)).await;
        waiting.unwrap_or_else(|_| Problem::new(StatusCode::GATEWAY_TIMEOUT, "timeout", "Сервер не успел. Уменьшите пакет").into_response())
    };
    let headers = response.headers_mut();
    headers.entry(header::CACHE_CONTROL).or_insert(HeaderValue::from_static("no-store"));
    headers.insert(header::X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff"));
    headers.insert(header::VARY, HeaderValue::from_static("Origin"));
    if let Some(origin) = origin {
        headers.insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, origin);
        headers.insert(header::ACCESS_CONTROL_ALLOW_METHODS, HeaderValue::from_static("GET, POST, PUT, DELETE"));
        headers.insert(header::ACCESS_CONTROL_ALLOW_HEADERS, HeaderValue::from_static("Authorization, Content-Type, X-Client"));
        headers.insert(header::ACCESS_CONTROL_MAX_AGE, HeaderValue::from_static("7200"));
        headers.insert(header::ACCESS_CONTROL_EXPOSE_HEADERS, HeaderValue::from_static("Content-Disposition"));
    }
    response
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn origins() {
        let guard = Guard::new(None, ["https://a.dev", "*.a.dev", "http://localhost:*"].map(String::from).to_vec());
        for ok in ["https://a.dev", "https://x.a.dev", "http://localhost:8123"] {
            assert!(guard.origin_allowed(ok), "{ok}");
        }
        for bad in ["", "null", "http://a.dev", "https://evila.dev", "https://.a.dev", "https://a.dev.evil.com", "http://localhost:80.evil.com", "http://localhost:"] {
            assert!(!guard.origin_allowed(bad), "{bad}");
        }
    }

    #[test]
    fn guessing_stops() {
        let guard = Guard::new(Some("right".into()), vec![]);
        let with = |token: &str| HeaderMap::from_iter([(header::AUTHORIZATION, HeaderValue::from_bytes(format!("Bearer {token}").as_bytes()).unwrap())]);
        let code = |token: &str, ip: &str| guard.check_token(&with(token), ip).err().map(|p| p.code);
        assert_eq!(guard.check_token(&HeaderMap::new(), "1").unwrap_err().code, "no_token");
        for _ in 0..10 {
            assert_eq!(code("x", "1"), Some("wrong_token"));
        }
        assert_eq!(code("x", "1"), Some("too_many_attempts"));
        assert_eq!(Guard::new(None, vec![]).check_token(&with(""), "1").unwrap_err().code, "closed", "без токена закрыто для всех");
    }

    #[test]
    fn address_comes_from_our_proxy() {
        let addr: SocketAddr = "10.0.0.1:5".parse().unwrap();
        let mut headers = HeaderMap::new();
        assert_eq!(client_ip(&headers, addr), "10.0.0.1");
        headers.insert("x-forwarded-for", "9.9.9.9, 1.2.3.4".parse().unwrap());
        assert_eq!(client_ip(&headers, addr), "1.2.3.4");
        headers.insert("x-forwarded-for", "2a00:1:2:3:4:5:6:7".parse().unwrap());
        assert_eq!(client_ip(&headers, addr), "2a00:1:2:3:");
    }
}
