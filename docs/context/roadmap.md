# Implemented milestones

See the [roadmap](../ROADMAP.md) for outstanding work and open decisions.

## v0.1 implemented

- Fixed per-run grants, a single gateway dispatch entry point, and three local adapters.
- Benign and suspicious offline replays with independent execution evidence.
- Local dashboard, versioned JSON export, and automated verification.

## v0.2 embeddable core

Hosts register typed tools and issue per-run grants. The direct labels example exercises canonical resource resolution and dispatch.

## v0.3 local MCP integration

An official SDK client can discover and invoke the shared label tool over stdio. Authorization remains in the embedded gateway. Verification covers synthetic data and local connections. Remote deployments and external pilot workloads are future work.

## v0.4 local authorization proxy

The local stdio proxy exposes one mapped label reader from an independent synthetic process. Verification counts discovery and execution in that process and checks contract drift, session teardown, and single-attempt forwarding.

## v0.5 third-party filesystem verification

Linux verification runs an unmodified, separately locked filesystem MCP server over stdio. A host-owned logical ID maps to one checked file location. Direct controls and a protocol observer verify selective forwarding in a disposable tree.

## v0.6 local developer CLI

The locally installable JavaScript CLI validates a versioned JSON configuration, verifies upstream prerequisites and discovery, and serves the existing filesystem mapping over stdio.
