//! Server library: wiring the axum router, state, and static-file serving.

pub mod net;
pub mod world;

use std::sync::Arc;
use std::time::Instant;

use axum::routing::{get, post};
use axum::Router;
use tower_http::cors::{Any, AllowOrigin, CorsLayer};
use tower_http::services::ServeDir;
use tower_http::trace::TraceLayer;

use aetherforge_protocol::parse_seed;

use net::ws::Hub;
use world::World;

pub struct ServerState {
    pub world: World,
    pub ws: Hub,
    pub start: Instant,
}

pub struct Config {
    pub seed: u64,
    pub port: u16,
    pub host: String,
    pub static_dir: Option<std::path::PathBuf>,
    pub allowed_origins: Vec<String>,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            seed: 0xDEADBEEF_u64,
            port: 3000,
            host: "0.0.0.0".to_string(),
            static_dir: None,
            allowed_origins: Vec::new(),
        }
    }
}

impl Config {
    pub fn parse_seed(s: &str) -> anyhow::Result<u64> {
        parse_seed(s).map_err(anyhow::Error::from)
    }
}

pub fn make_state(cfg: &Config) -> Arc<ServerState> {
    Arc::new(ServerState {
        world: World::new(cfg.seed),
        ws: Hub::new(1024),
        start: Instant::now(),
    })
}

pub fn router(state: Arc<ServerState>, cfg: &Config) -> Router {
    let api = Router::new()
        .route("/health", get(net::rest::health))
        .route("/chunk/:cx/:cz", get(net::rest::get_chunk))
        .route("/block", post(net::rest::set_block))
        .route("/ws", get(net::ws::ws_handler))
        .with_state(state.clone());

    let mut router = Router::new()
        .nest("/api", api)
        .layer(TraceLayer::new_for_http());

    if let Some(dir) = &cfg.static_dir {
        router = router.fallback_service(ServeDir::new(dir));
    }

    let cors = if cfg.allowed_origins.is_empty() {
        CorsLayer::very_permissive()
    } else {
        CorsLayer::new()
            .allow_origin(AllowOrigin::list(
                cfg.allowed_origins
                    .iter()
                    .map(|o| o.parse().expect("invalid origin header in CORS list"))
                    .collect::<Vec<_>>(),
            ))
            .allow_methods([
                axum::http::Method::GET,
                axum::http::Method::POST,
                axum::http::Method::OPTIONS,
            ])
            .allow_headers(Any)
    };

    router.layer(cors)
}
