# Vicem Data Contracts (JSON Schema 2020-12)

This directory defines the formal, versioned JSON Schema contracts for Vicem's persisted artifacts and MCP server surface.

| Schema | Artifact / Surface | Stability |
| :--- | :--- | :--- |
| [baton.schema.json](./baton.schema.json) | `.vicem/baton.json` | Stable (SemVer) |
| [ledger.schema.json](./ledger.schema.json) | `.vicem/ledger.json` | Stable (SemVer) |
| [metrics.schema.json](./metrics.schema.json) | `.vicem/metrics.json` | Stable (SemVer) |
| [mcp-tools.schema.json](./mcp-tools.schema.json) | `McpServerAdapter` tools & resources | Stable (SemVer) |

## Versioning Policy
- **Minor (`1.x.0`)**: Additive optional fields only; existing consumers continue working without changes.
- **Major (`2.0.0`)**: Breaking removals, type changes, or renamed required fields.

## Validation
Run the zero-dependency contract validator locally or in CI:

```bash
npm run check:schemas
```
