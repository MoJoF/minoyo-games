//! Настройки из переменных окружения.

use std::net::SocketAddr;
use std::path::PathBuf;

use yopix_core::Limits;

/// Короче этого токен подобрать слишком просто.
pub const MIN_TOKEN: usize = 24;

#[derive(Clone, Debug)]
pub struct Config {
    pub addr: SocketAddr,
    pub data_dir: PathBuf,
    /// Без него сервер отвечает только на проверку здоровья.
    pub token: Option<String>,
    /// С каких сайтов можно обращаться из браузера: точный адрес, `*.домен` или `http://localhost:*`.
    pub origins: Vec<String>,
    pub limits: Limits,
    pub max_projects: usize,
    /// Сколько рисунков держать в памяти вместе с их историей отмены.
    pub max_open: usize,
    pub max_body: usize,
    /// Адрес, по которому сервер виден снаружи: из него складываются ссылки на готовые файлы.
    pub public_url: String,
}

impl Config {
    /// Читает окружение. Непонятное значение это ошибка, а не тихое значение по умолчанию.
    pub fn from_env() -> Result<Self, String> {
        Self::read(|name| std::env::var(name).ok())
    }

    fn read(get: impl Fn(&str) -> Option<String>) -> Result<Self, String> {
        let number = |name: &str, default: usize| match get(name).filter(|v| !v.is_empty()) {
            None => Ok(default),
            Some(value) => value.parse::<usize>().ok().filter(|&n| n > 0).ok_or(format!("{name}: нужно число больше нуля, а не «{value}»")),
        };
        let bind = get("BIND").unwrap_or_else(|| "0.0.0.0".into());
        let port = number("PORT", 8122)?;
        let addr = format!("{bind}:{port}").parse().map_err(|_| "неверные BIND или PORT".to_string())?;
        let token = get("YOPIX_TOKEN").map(|t| t.trim().to_string()).filter(|t| !t.is_empty());
        if token.as_ref().is_some_and(|t| t.len() < MIN_TOKEN) {
            return Err(format!("YOPIX_TOKEN короче {MIN_TOKEN} знаков: его слишком легко подобрать"));
        }
        let origins = get("ALLOWED_ORIGINS").unwrap_or_default().split(',').map(|s| s.trim().to_string()).filter(|s| !s.is_empty()).collect();
        let megabytes = number("MAX_DOCUMENT_MB", 32)? << 20;
        let limits = Limits { side: number("MAX_SIDE", 1024)?.min(4096) as u32, pixel_bytes: megabytes, history_bytes: number("MAX_HISTORY_MB", 32)? << 20, ..Limits::default() };
        Ok(Config {
            addr,
            data_dir: get("DATA_DIR").unwrap_or_else(|| "data".into()).into(),
            token,
            origins,
            limits,
            max_projects: number("MAX_PROJECTS", 300)?,
            max_open: number("MAX_OPEN", 6)?,
            max_body: number("MAX_BODY_MB", 16)? << 20,
            public_url: get("PUBLIC_URL").filter(|v| !v.is_empty()).unwrap_or_else(|| format!("http://localhost:{port}")).trim_end_matches('/').to_string(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(vars: &[(&str, &str)]) -> Result<Config, String> {
        Config::read(|name| vars.iter().find(|(n, _)| *n == name).map(|(_, v)| v.to_string()))
    }

    #[test]
    fn defaults_and_mistakes() {
        let config = read(&[]).unwrap();
        assert_eq!((config.addr.port(), config.token, config.origins.len()), (8122, None, 0));
        let config = read(&[("ALLOWED_ORIGINS", " https://a.dev, *.b.dev ,"), ("MAX_SIDE", "64")]).unwrap();
        assert_eq!((config.origins, config.limits.side), (vec!["https://a.dev".to_string(), "*.b.dev".into()], 64));
        assert_eq!(read(&[("YOPIX_TOKEN", " ")]).unwrap().token, None, "пустой токен закрывает доступ");
        for bad in [("YOPIX_TOKEN", "короткий"), ("PORT", "нет"), ("MAX_SIDE", "0")] {
            assert!(read(&[bad]).is_err(), "{bad:?}");
        }
    }
}
