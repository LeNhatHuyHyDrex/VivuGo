# Read-only Figma access for design audits

## Choosing a path

| Path | Works from WorkBuddy? | Access | Requires |
|---|---|---|---|
| Remote MCP `https://mcp.figma.com/mcp` | **No** | read+write | client must be in Figma's MCP Catalog |
| REST API + Personal Access Token | **Yes** | read-only | a PAT |
| Desktop MCP `http://127.0.0.1:3845/mcp` | Yes | read-only | Figma desktop app installed and running |
| Plugin bridge (talk-to-figma family) | Yes | read+write | Figma desktop + WebSocket + plugin |

**Default to REST API + PAT** for audits. It needs nothing installed and is read-only by construction.

Remote MCP does not work: Dynamic Client Registration at
`POST https://api.figma.com/v1/oauth/mcp/register` returns 403 for any client name, so only clients
pre-issued a `client_id` by Figma can complete OAuth. This is not a plan limitation. Do not retry it.

## Token handling

The token has the prefix `figd_`. Store it in an environment variable, never in a config file that
could be committed or in the deliverables.

```powershell
[Environment]::SetEnvironmentVariable("FIGMA_API_KEY","figd_...","User")
[Environment]::GetEnvironmentVariable("FIGMA_API_KEY","User")   # verify
```

Notes:
- `setx` may not take effect inside a sandboxed shell; use `[Environment]::SetEnvironmentVariable` with scope `"User"`.
- Avoid `reg query` (often blocked by program allowlists).
- A token pasted into chat should be rotated by the user afterwards.
- Env var changes only reach a process started after the change — a full restart may be required for MCP servers.

## Verify the token

```bash
curl -s -H "X-Figma-Token: $FIGMA_API_KEY" https://api.figma.com/v1/me
# -> {"id":...,"email":...,"handle":...}
```

## Extract the file key and node IDs

From `figma.com/design/<fileKey>/<name>?node-id=1234-5678`:

- `fileKey` = the segment after `/design/`.
- `nodeId` = `node-id` with `-` converted to `:` → `1234:5678`.
- `node-id=0-1` means the whole canvas / page.

## Inventory the frames

```bash
curl -s -H "X-Figma-Token: $FIGMA_API_KEY" \
  "https://api.figma.com/v1/files/<fileKey>?depth=2"
```

At `depth=2`, top-level frames live under `document.children[].children[]`. Also read the `styles`
and `components` maps — an empty or tiny `components` map means the design has no published
component library and is not implementation-ready.

## Render frames to PNG

```bash
curl -s -H "X-Figma-Token: $FIGMA_API_KEY" \
  "https://api.figma.com/v1/images/<fileKey>?ids=1:1,2:2&format=png&scale=1"
```

The response maps node ID → a short-lived S3 URL. Download each URL to disk, then **open the images**
and assess them visually. An audit based only on node names is worthless.

Use `scale=1` for full-page frames; higher scales explode file size. Prefer `format=svg` for icons
and vector nodes.

Two scripts wrap inventory + render + download. Use whichever runtime works in the current
environment.

**PowerShell (verified working on Windows — preferred here):**

```powershell
& .\scripts\export_figma_frames.ps1 -FileKey <fileKey> -OutDir .\docs\figma-assets -Scale 1
```

It reads `FIGMA_API_KEY` from User scope automatically, prints the inventory, downloads one PNG per
frame as `<NN>-<slug>.png`, and writes `_inventory.json`. It also warns when `components` is 0.

**Python (portable, no third-party deps):**

```bash
FIGMA_API_KEY=figd_... python scripts/export_figma_frames.py <fileKey> <outDir> [--scale 1]
```

## Known failure modes

- **Native executables may not launch from the PowerShell tool.** In some sandboxed Windows hosts,
  `& python.exe ...` silently does nothing and `$LASTEXITCODE` comes back empty, while
  `Invoke-RestMethod` / `Invoke-WebRequest` work fine. When that happens, use the `.ps1` script
  (pure PowerShell) instead of shelling out to Python.
- **PowerShell tool stdout may be swallowed.** If a command reports success but prints nothing,
  redirect output to a file (`... *>&1 | Out-File -FilePath $log -Encoding utf8`) and read the file
  back with the Read tool.

- **MCP tool calls arriving with empty arguments.** Some hosts fail to forward parameters to
  `get_figma_data` / `download_figma_images`, producing a loop of "must have required property
  fileKey" even when the arguments were supplied. When this happens, stop retrying the MCP tool and
  fall back to the REST API via shell — it is the same data.
- **Assuming a missing component library.** Check the `components` map before claiming a design
  system exists.
- **Claiming write access.** `use_figma` / `generate_figma_design` are remote-only and unavailable
  here. Writing requires a plugin bridge, and officially requires a Full seat plus edit rights on the
  file. Dev seats are read-only outside drafts.
- **Committing the token.** Roadmap deliverables are commit targets. Refer to the token only by
  variable name.
