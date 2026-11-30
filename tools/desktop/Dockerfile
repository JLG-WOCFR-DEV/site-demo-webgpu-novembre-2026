FROM rust:1.99-trixie
RUN apt-get update && apt-get install -y --no-install-recommends libasound2-dev libfontconfig1-dev libwayland-dev libxkbcommon-x11-dev libxcb1-dev libssl-dev libzstd-dev clang cmake pkg-config && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY Cargo.toml Cargo.lock ./
COPY crates ./crates
ENV CARGO_PROFILE_DEV_DEBUG=0
RUN cargo build --locked -p carnet-desktop && cargo test --locked -p carnet-desktop
