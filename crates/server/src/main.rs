//! AetherForge server entry point.

use std::net::SocketAddr;
use std::path::PathBuf;

use clap::Parser;
use tracing_subscriber::EnvFilter;

use aetherforge_server::{router, Config};

/// Arguments for the AetherForge authoritative server.
#[derive(Debug, Parser)]
#[command(name = "aetherforge-server", version, about)]
pub struct Args {
    /// World-generation seed (decimal or 0x-hex). [env: AETHERFORGE_SEED]
    #[arg(long, env = "AETHERFORGE_SEED", default_value = "0xDEADBEEF")]
    seed: String,

    /// HTTP listen port. [env: AETHERFORGE_PORT]
    #[arg(long, env = "AETHERFORGE_PORT", default_value_t = 3000)]
    port: u16,

    /// Listen address. [env: AETHERFORGE_HOST]
    #[arg(long, env = "AETHERFORGE_HOST", default_value = "0.0.0.0")]
    host: String,

    /// Directory of prebuilt web client to serve at `/`. Empty = API only.
    #[arg(long, env = "AETHERFORGE_STATIC_DIR")]
    static_dir: Option<PathBuf>,

    /// Extra CORS origins allowed (passed straight to tower-http).
    /// Empty list = permissive (good for local dev).
    #[arg(long, env = "AETHERFORGE_CORS", value_delimiter = ',', num_args = 0..)]
    cors: Vec<String>,
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")))
        .init();

    let args = Args::parse();

    let cfg = Config {
        seed: Config::parse_seed(&args.seed)?,
        port: args.port,
        host: args.host.clone(),
        static_dir: args.static_dir.clone(),
        allowed_origins: args.cors.clone(),
    };

    let addr: SocketAddr = format!("{}:{}", cfg.host, cfg.port).parse()?;
    let state = aetherforge_server::make_state(&cfg);

    tracing::info!(
        seed = cfg.seed,
        %addr,
        static_dir = ?cfg.static_dir,
        "AetherForge server starting"
    );

    let app = router(state, &cfg);
    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;

    Ok(())
}
