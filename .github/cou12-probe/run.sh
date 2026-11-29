#!/usr/bin/env bash
set -eu
evidence="$RUNNER_TEMP/cou12-evidence"
mkdir -p "$evidence"
phase=prepare
trap 'printf "failed_phase=%s exit_code=%s\n" "$phase" "$?" | tee "$evidence/early-failure.txt"' ERR
root="$(mktemp -d /tmp/cou12.XXXXXXXX)"
base=381b400f6de2fbee117a203ceb40c8a27cb52aea
phase=pack
mkdir "$root/source"
git archive "$base" | tar -xf - -C "$root/source"
archive="$(cd "$root/source" && npm pack --silent --pack-destination "$root")"
phase=install
mkdir "$root/pkg" "$root/project" "$root/home" "$root/core"
tar -xzf "$root/$archive" -C "$root/pkg" --strip-components=1
app="$root/home/herdr-app"
node "$root/pkg/herdr/install.js" --app-home "$app" >"$root/installer.log"
cli="$app/mods/council/engine/bin/council.js"
test -f "$app/mods/council/.council-install.json"
digest=3054ec3992ce80c5715d721caa9dcefa6056721d15dc113f4750afce763ba5df
phase=download_core
curl --fail --silent --show-error --location --max-time 60 --proto '=https' --proto-redir '=https' -o "$root/core.tar.gz" https://releases.herdr.dev/core/0.1.22/herdr-core-linux-x86_64.tar.gz
printf '%s  %s\n' "$digest" "$root/core.tar.gz" | sha256sum --check --status
tar -xzf "$root/core.tar.gz" -C "$root/core"
phase=core_layout
ln -s herdr-core "$root/core/hc"
hc="$root/core/hc"
test -x "$hc"
node="$(command -v node)"
export HOME="$root/home" XDG_CONFIG_HOME="$root/home/config" XDG_DATA_HOME="$root/home/data" XDG_STATE_HOME="$root/home/state"
export XDG_CACHE_HOME="$root/home/cache" HERDR_APP_HOME="$app" HC_SESSION="cou12-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
# The Runner's existing user manager and the Core test have separate runtime paths.
export COU12_SYSTEMD_DIR="/run/user/$(id -u)"
export XDG_RUNTIME_DIR="$root/home/runtime"
mkdir -m 700 "$XDG_RUNTIME_DIR"
core_started=0
cleanup() {
  if [[ "$core_started" == 1 ]]; then
    if ! grep -q '"owned_terminal_removed": true' "$evidence/peer.json" 2>/dev/null; then
      printf '%s\n' 'isolated_core_stop=deferred_to_runner_teardown_with_unverified_terminal' >>"$evidence/platform.txt"
      return
    fi
    if "$hc" server stop >"$root/core-stop.txt" 2>&1; then
      printf '%s\n' 'isolated_core_stop=pass' >>"$evidence/platform.txt"
    else
      printf '%s\n' 'isolated_core_stop=unconfirmed_runner_teardown' >>"$evidence/platform.txt"
    fi
  fi
}
trap cleanup EXIT
{
  printf '%s\n' "os=$ImageOS image=$ImageVersion arch=$(uname -m) kernel=$(uname -r)" "node=$("$node" --version)" "core=$("$hc" --version)" "core_archive_sha256=$digest"
  printf 'council_archive_sha256=%s\n' "$(sha256sum "$root/$archive" | cut -d ' ' -f 1)"
  printf 'installed_cli_sha256=%s\n' "$(sha256sum "$cli" | cut -d ' ' -f 1)"
  printf 'council_sha=%s\n' "$base"
  printf 'harness_sha=%s\npackage_tree=%s\n' "$(git rev-parse HEAD)" "$(git rev-parse "$base^{tree}")"
} >"$evidence/platform.txt"
phase=core_skill
"$hc" --skill >"$root/hc-skill.txt"
curl -fsSL --max-time 30 https://raw.githubusercontent.com/herdrdev/herdr-core/v0.1.22/crates/herdr-core/src/SKILL.md -o "$root/reviewed-skill.txt"
cmp "$root/hc-skill.txt" "$root/reviewed-skill.txt"
printf 'hc_skill_pin=match\n' >>"$evidence/platform.txt"
phase=run_probes
"$hc" server start >"$root/core-start.txt" 2>&1 && core_started=1
python3 .github/cou12-probe/probe.py "$root" "$evidence" "$node" "$cli" "$hc" "$core_started"
