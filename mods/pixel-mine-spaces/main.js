// Adapted from the Spaces mod shipped with Herdr Desktop 0.1.16 (Apache-2.0).
// Pixel Mine changes the row presentation, adds keyboard navigation, and supports custom per-Space material icons. See LICENSE.
// Workspace spaces: stable colored avatars (or custom material icons), worktrees under their checkout,
// grouped by machine when more than one is known. After a space's name, the repo
// its first terminal is in now, only where unusual: branch, ahead/behind. Expand a Space to see its reported agents. Click to
// switch, right-click for its menu, drag to reorder.

import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle } from "gpui-base";
import { focused, notify, agents, terminals, spaces, machines, panes, run, openOverlay, closeOverlay, props, exec, hc, theme, shared, setShared, watchFolder, window, layout, checking, nextCommand } from "herdr";
import { hierarchyAction, hierarchyRows, projectNativeAgentHierarchy, terminalIncarnation } from "./native-agent-hierarchy.js";
import { projectAgentRegistry } from "./agent-registry.js";
import { monitorCharacter, ROSTER } from "./character-lookup.js";
import { describeSpaces, navigationTarget, sortedAgentRows, treePreferenceKey, treePreference, spacesPanelHeight, spacesExpandedSize, terminalDisplayLabels } from "./presentation.js";
import {
  assignRandomSpaceMaterial,
  ensureSpaceMaterials,
  groupedSpaceMaterials,
  resetSpaceMaterial,
  resolveSpaceMaterial,
  setSpaceMaterial,
  shouldShowSpaceIconTooltip,
  spaceIconStorageKey,
  spaceIconTooltip,
} from "./space-icons.js";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// The sidebar's rail goes by its width, not a flag: dragging its edge narrows it too.
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

// Where a space is now: its first terminal's live folder, else where it was made.
// `ps`: panes(), read once by the caller (each read copies every pane).
function place(s, ps) {
  const tabs = new Set((s.tabs ?? []).map((c) => c.id));
  return ps.find((p) => tabs.has(p.tab) && p.cwd)?.cwd || s.folder;
}
const rowHeight = ({ tree }) => (tree ? 28 : 30);
const RAIL_CELL = 32;
const railCell = (el) => h_flex().flex_none().justify_center().child(el);
const where = (s, ps) => JSON.stringify([s.machine ?? null, place(s, ps)]);
const base = (path) => path.replace(/\/+$/, "").split("/").pop();
// Changes made outside Herdr (an editor's save, a commit in another app): looked
// for this often, in repos the list shows, while the window is in front.
const FALLBACK = 60000;
// Places looked at together (two git runs each). All at once, a few hundred spaces
// run out of the app's open files (256 when started from the Dock on macOS) or
// past a machine core's 16 running execs, and those spaces wait for FALLBACK.
const AT_ONCE = 6;

// Both runs, finished: a place isn't done while one of its runs still holds a slot.
async function both(a, b) {
  const done = await Promise.allSettled([a, b]);
  const failed = done.find((d) => d.status === "rejected");
  if (failed) throw failed.reason;
  return done.map((d) => d.value);
}

// What a stored color name looks like on an avatar (the same in every mod
// that draws space avatars): one strong color per hue, light and dark alike.
const MARK = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a" };

// A space speaks up only when something in it needs you.
export function glyph(status) {
  return status === "blocked" || status === "done" ? "●" : "·";
}

export function tone(t, status) {
  return t[status] ?? t.unknown;
}

function treeColor(t, status) {
  return ({ working: t.working, idle: t.muted, blocked: t.blocked, error: t.ansi1, done: t.done })[status] ?? t.dim;
}

function shuffleIcon(color) {
  const px = (x, y, w = 2, h = 2) => div().absolute().left(x).top(y).w(w).h(h).bg(color);
  return div().relative().w(12).h(11).flex_none()
    .child(px(0, 2, 3, 2))
    .child(px(3, 4, 2, 2))
    .child(px(5, 6, 2, 2))
    .child(px(7, 7, 3, 2))
    .child(px(9, 6, 1, 1))
    .child(px(10, 7, 2, 2))
    .child(px(9, 9, 1, 1))
    .child(px(0, 7, 3, 2))
    .child(px(3, 6, 2, 1))
    .child(px(7, 2, 3, 2))
    .child(px(9, 1, 1, 1))
    .child(px(10, 2, 2, 2))
    .child(px(9, 4, 1, 1));
}

export default class Spaces extends View {
  init(_props, cx) {
    this.isMaterialPicker = props()?.part === "material-picker";
    if (this.isMaterialPicker) {
      this.pickerFocus = cx.focus_handle();
      this.pickerResetFocus = cx.focus_handle();
      this.pickerRandomFocus = cx.focus_handle();
      this.pickerCancelFocus = cx.focus_handle();
      this.pickerItemFocus = new Map();
      for (const group of groupedSpaceMaterials()) {
        for (const item of group.materials) {
          this.pickerItemFocus.set(item.id, cx.focus_handle());
        }
      }
      return;
    }
    this.git = {}; // where() -> { name, branch, ahead, behind, repo, linked }, null: not a repo
    this.checked = {}; // where() -> when it was last looked at
    this.unsure = new Set(); // where()s git couldn't answer for (a machine away)
    this.pending = new Set(); // where()s to look at next
    this.busy = {}; // pane -> an agent working or a program in front of its shell
    this.ready = {}; // machine -> its layout was readable at the last look
    this.at = {}; // space -> its where() at the last look
    this.watching = new Map(); // local repos' pending folder watches
    // Spaces made while this runs wait (at most a moment) for their git, so a
    // worktree appears under its repo instead of jumping there.
    this.shown = new Set(spaces().map((s) => s.id));
    this.born = {};
    this.pressed = null;
    this.over = null;
    this.suppressedTooltipSpaceId = null;
    this.knownIconSpaceKeys = new Set();
    this.scroll = ScrollHandle.new(); // the list's position: the active space is brought into view through it
    this.rowFocus = new Map();
    this.rowIndexes = new Map();
    this.treeHandles = new Map();
    this.hierarchy = new Map();
    this.hierarchyCounts = new Map();
    this.branchExpansion = new Map();
    this.newFocus = cx.focus_handle();
    this.compactFocus = cx.focus_handle();
    this.syncRowFocus(spaces(), cx);
    this.activeAt = -1; // the active space's place among the list's children (headers and rows), -1 when not drawn
    this.machines = [];
    try {
      this.reconnecting = JSON.parse(localStorage.getItem("machines.reconnecting") ?? "{}");
      if (!this.reconnecting || typeof this.reconnecting !== "object" || Array.isArray(this.reconnecting)) this.reconnecting = {};
      for (const state of Object.values(this.reconnecting)) state.busy = false;
    } catch { this.reconnecting = {}; }
    try { this.folded = new Set(JSON.parse(localStorage.getItem("machines.folded") ?? "[]")); } catch { this.folded = new Set(); }
    if (checking()) return;
    this.ensureMaterialsForSpaces(spaces());
    cx.spawn(async cx => {
      for (;;) {
        if (await nextCommand() !== "focus") continue;
        const active = spaces().find(space => space.active)?.id;
        if (this.rowIndexes.has(active)) this.focusRow(active, cx);
        else if (this.rowIndexes.size) this.focusRow(this.rowIndexes.keys().next().value, cx);
        else this.newFocus.focus();
      }
    });
    this.refreshMachines(cx);
    cx.timer.every(15000, cx => this.refreshMachines(cx));
    // Refresh only when the refs could have changed (see `due`).
    cx.timer.every(250, (cx) => this.checkNew(cx));
  }

  focusRow(id, cx) {
    this.rowFocus.get(id)?.focus();
    this.scroll.scroll_to_item(this.rowIndexes.get(id));
    cx.notify();
  }

  syncRowFocus(sp, cx) {
    const ids = new Set(sp.map(space => space.id));
    let changed = false;
    for (const [id, handle] of this.rowFocus) {
      if (!ids.has(id)) {
        handle.release();
        this.rowFocus.delete(id);
        changed = true;
      }
    }
    for (const id of ids) {
      if (!this.rowFocus.has(id)) {
        this.rowFocus.set(id, cx.focus_handle());
        changed = true;
      }
    }
    return changed;
  }

  keyboardRow(event, cx, id, group) {
    const key = event.keystroke;
    if (group && (key === "left" || key === "right")) {
      this.changePreference(group.spaceKey, { expanded: key === "right" }, cx);
    } else if (key === "enter" || key === "space") {
      run("space.select", { id });
    } else {
      const target = navigationTarget([...this.rowIndexes.keys()], id, key);
      if (target == null) return;
      this.focusRow(target, cx);
    }
    cx.stop_propagation();
  }

  keyboardTarget(el, id, t, group) {
    const handle = this.rowFocus.get(id);
    if (!handle) return el;
    return el.track_focus(handle).tab_stop(true)
      .border_1().border_color("#00000000").focus(focus => focus.border_color(t.accent))
      .on_key_down((event, cx) => this.keyboardRow(event, cx, id, group));
  }

  checkNew(cx) {
    let handlesChanged = false;
    for (const key of this.visibleTreeHandles ?? []) {
      if (!this.treeHandles.has(key)) {
        this.treeHandles.set(key, cx.focus_handle());
        handlesChanged = true;
      }
    }
    for (const [key, handle] of this.treeHandles) {
      if (!this.visibleTreeHandles?.has(key)) {
        handle.release();
        this.treeHandles.delete(key);
      }
    }
    if (handlesChanged) cx.notify();
    if (this.pendingNavigation) {
      const target = this.pendingNavigation;
      this.pendingNavigation = null;
      const actual = focused();
      if (actual?.space !== target.spaceId || actual?.pane !== target.paneId || actual?.terminal !== target.terminalId)
        notify({ title: "Could not confirm agent focus", level: "warning" });
    }
    const now = Date.now();
    const sp = spaces();
    const assignedMaterials = this.ensureMaterialsForSpaces(sp);
    for (const s of sp) if (!this.shown.has(s.id)) this.born[s.id] ??= now;
    const ps = panes();
    this.refreshHierarchy(sp, ps, cx);
    const due = this.due(now, sp, ps);
    if (due.size) this.refreshGit(due, cx);
    if (assignedMaterials || this.syncRowFocus(sp, cx) || sp.some((s) => !this.shown.has(s.id)) || this.orderingDue(now)) cx.notify();
  }

  // Places whose git could have changed: new ones (a new space, a cd), where a
  // command or an agent's turn just ended (a checkout, a commit, edits), those on
  // a machine that is back, and repos in view whose fallback is due.
  due(now, sp, ps) {
    // Moved there: what it knew of that place may be old.
    const at = {};
    for (const s of sp) at[s.id] = where(s, ps);
    const keys = new Set(Object.values(at).filter((k) => JSON.parse(k)[1]));
    for (const k of Object.keys(this.git)) if (!keys.has(k)) {
      delete this.git[k];
      delete this.checked[k];
      this.unsure.delete(k);
    }
    const repos = new Set(Object.values(this.git).filter(Boolean).map((g) => g.repo));
    for (const [repo, pending] of this.watching) if (!repos.has(JSON.stringify([null, repo]))) {
      this.watching.delete(repo);
      pending.cancel();
    }
    const due = new Set([...keys].filter((k) => !(k in this.git)));
    for (const [id, k] of Object.entries(at)) if (this.at[id] && this.at[id] !== k && keys.has(k)) due.add(k);
    this.at = at;
    const spaceOf = {};
    for (const s of sp) for (const t of s.tabs ?? []) spaceOf[t.id] = s;
    const busy = {};
    for (const p of ps) {
      if (!p.terminal || !spaceOf[p.tab]) continue;
      busy[p.pane] = p.status === "working" || !(p.program?.shell || p.program?.agent);
      if (this.busy[p.pane] && !busy[p.pane]) this.sameRepo(at[spaceOf[p.tab].id], keys).forEach((k) => due.add(k));
    }
    this.busy = busy;
    for (const m of machines()) {
      const ready = m.layout === "ready";
      if (ready && this.ready[m.name] === false) for (const k of keys) if (JSON.parse(k)[0] === m.name) due.add(k);
      this.ready[m.name] = ready;
    }
    if (window().active) {
      for (const k of keys) {
        const asks = this.git[k] || this.unsure.has(k);
        if (asks && !this.folded.has(JSON.parse(k)[0]) && now - (this.checked[k] ?? 0) > FALLBACK) due.add(k);
      }
    }
    return due;
  }

  // `key` and the other places in its repo (a commit there moves their ahead/behind).
  sameRepo(key, keys) {
    const repo = this.git[key]?.repo;
    return [key, ...(repo ? [...keys].filter((k) => this.git[k]?.repo === repo) : [])];
  }

  refreshMachines(cx) {
    cx.spawn(async cx => {
      try { const r = await hc(["machine", "ls", "--json"]); if (r.code === 0) this.machines = (JSON.parse(r.stdout).machines ?? []).filter((m) => !m.temporary); } catch {}
      cx.notify();
    });
  }

  rebuilt(machine) {
    return machine?.state === "unreachable" && /^a different core answers there \("[^"]+"\)$/.test(machine.why ?? "");
  }

  reconnect(machine, cx) {
    const name = machine.name;
    if (this.reconnecting[name]?.busy) return;
    const state = this.reconnecting[name] ??= { machine, removed: false };
    state.busy = true;
    state.error = null;
    localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
    cx.notify();
    cx.spawn(async cx => {
      try {
        const ask = async args => {
          const r = await hc([...args, "--json"]);
          if (r.code !== 0) {
            let error;
            try { error = JSON.parse(r.stdout || r.stderr).error?.message; } catch {}
            throw new Error(error || r.stderr || r.stdout || "Couldn't connect.");
          }
        };
        if (!state.removed) {
          await ask(["machine", "rm", name]);
          state.removed = true;
          localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
        }
        const args = ["machine", "add"];
        if (machine.via) args.push("--via", machine.target);
        else args.push(machine.target);
        args.push("--name", name);
        if (machine.session) args.push("--session", machine.session);
        if (machine.temporary) args.push("--temp");
        await ask(args);
        this.folded.delete(name);
        localStorage.setItem("machines.folded", JSON.stringify([...this.folded]));
        delete this.reconnecting[name];
      } catch (e) {
        state.error = String(e.message ?? e);
        state.busy = false;
      }
      localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
      this.refreshMachines(cx);
      cx.notify();
    });
  }

  // One look at a time, each place once however often it was asked for meanwhile.
  refreshGit(keys, cx) {
    for (const k of keys) this.pending.add(k);
    if (this.refreshing) return;
    this.refreshing = true;
    cx.spawn(async (cx) => {
      while (this.pending.size) {
        const keys = [...this.pending];
        this.pending.clear();
        let next = 0;
        await Promise.all(Array.from({ length: Math.min(AT_ONCE, keys.length) }, async () => {
          while (next < keys.length) await this.check(keys[next++], cx);
        }));
      }
      this.refreshing = false;
      cx.notify();
    });
  }

  // One place's git: branch, ahead/behind, its repo.
  async check(key, cx) {
    const [on, cwd] = JSON.parse(key);
    this.checked[key] = Date.now();
    this.unsure.delete(key);
    try {
      // Ref-only reads avoid scanning the worktree or waking its index watch.
      // Two reads: a folder name may itself contain a newline.
      const [r, common] = await both(
        exec("git", ["rev-parse", "--path-format=absolute", "--show-toplevel"], { cwd, on }),
        exec("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd, on }),
      );
      if (r.code !== 0 || common.code !== 0) {
        // Only git's own "no" is remembered as no repo; anything else is asked again.
        if (!/not a git repository/i.test(r.code !== 0 ? r.stderr : common.stderr)) {
          this.unsure.add(key);
          this.git[key] ??= null;
        } else this.git[key] = null;
        return;
      }
      // The repo's own .git folder names it; a worktree's top differs from it.
      const top = r.stdout.replace(/\n$/, ""), repo = common.stdout.replace(/\n$/, "");
      const [branch, counts] = await both(
        exec("git", ["symbolic-ref", "-q", "HEAD"], { cwd, on }),
        exec("git", ["rev-list", "--left-right", "--count", "HEAD...@{upstream}"], { cwd, on }),
      );
      const name = repo.endsWith("/.git") ? base(repo.slice(0, -5)) : base(repo).replace(/\.git$/, "");
      const [ahead, behind] = counts.code === 0 ? counts.stdout.trim().split(/\s+/).map(Number) : [0, 0];
      const info = { name, branch: branch.code === 0 ? branch.stdout.trim().replace(/^refs\/heads\//, "") : "(detached)", ahead, behind, repo: JSON.stringify([on, repo]), linked: repo !== `${top}/.git` };
      this.git[key] = info;
      if (!on) this.watch(repo, cx);
    } catch {
      // Couldn't ask (the machine is away): keep what it showed, look again later.
      this.git[key] ??= null;
      this.unsure.add(key);
    }
  }

  watch(repo, cx) {
    if (this.watching.has(repo)) return;
    const pending = watchFolder(repo);
    this.watching.set(repo, pending);
    cx.spawn(async (cx) => {
      let current = pending;
      try {
        for (;;) {
          await current;
          if (this.watching.get(repo) !== current) return;
          const mine = JSON.stringify([null, repo]);
          const keys = Object.keys(this.git).filter((k) => this.git[k]?.repo === mine);
          if (!keys.length) break;
          this.refreshGit(keys, cx);
          current = watchFolder(repo);
          this.watching.set(repo, current);
        }
      } catch {}
      if (this.watching.get(repo) === current) this.watching.delete(repo);
    });
  }

  menu(w) {
    // A popup is as tall as its items; height is only the most.
    openOverlay({ mod: "menu", kind: "popup", width: 200, height: 260, props: { tab: "space", target: { id: w.id } } });
  }

  orderingDue(now) {
    return this.ordering && now - this.ordering.at >= 1000
      && this.ordering.machines.every(name => machines().some(m => m.name === name && m.layout === "ready"));
  }

  // Spaces in order, each worktree space moved under its main checkout's.
  ordered(sp, ps) {
    const ready = (w) => this.shown.has(w.id) || where(w, ps) in this.git || Date.now() - (this.born[w.id] ??= Date.now()) > 1500;
    for (const w of sp) if (!this.shown.has(w.id) && ready(w)) this.shown.add(w.id);
    const list = sp.map((w, i) => ({ w, i, g: this.git[where(w, ps)] ?? null }));
    const mains = new Set(list.filter((r) => r.g && !r.g.linked).map((r) => r.g.repo));
    const nested = (r) => r.g?.linked && mains.has(r.g.repo);
    const out = [];
    const placed = new Set(); // repos whose worktrees are listed (under the first of its spaces)
    for (const r of list) {
      if (nested(r)) continue;
      out.push({ ...r, tree: null });
      if (!r.g || r.g.linked || placed.has(r.g.repo)) continue;
      placed.add(r.g.repo);
      const kids = list.filter((k) => nested(k) && k.g.repo === r.g.repo);
      kids.forEach((k, n) => out.push({ ...k, tree: n === kids.length - 1 ? "└─" : "├─" }));
    }
    // Simulate the batch so later indexes include earlier moves. An attempted
    // write can lose a sync conflict: allow the echo to settle before retrying.
    const order = sp.map(w => w.id);
    const target = out.map(r => r.w.id);
    const key = JSON.stringify([order, target, machines()]);
    if (order.every((id, i) => id === target[i])) {
      this.ordering = null;
    } else if (this.ordering?.key !== key || this.orderingDue(Date.now())) {
      const moved = new Set();
      this.ordering = { key, at: Date.now(), machines: [] };
      for (let i = 0; i < out.length; i++) {
        const from = order.indexOf(out[i].w.id);
        if (from === i) continue;
        run("space.move", { id: out[i].w.id, index: i + 1 });
        moved.add(out[i].w.machine ?? null);
        order.splice(i, 0, order.splice(from, 1)[0]);
      }
      this.ordering.machines = [...moved];
    }
    return out.filter(r => this.shown.has(r.w.id));
  }

  // The rows, under a header per machine once one isn't this computer.
  grouped(t, collapsed, sp, ps) {
    const rows = this.ordered(sp, ps);
    const machineRows = new Map();
    for (const row of rows) {
      const machine = row.w.machine ?? null;
      if (!machineRows.has(machine)) machineRows.set(machine, []);
      machineRows.get(machine).push(row);
    }
    const presentations = new Map();
    for (const [machine, members] of machineRows) {
      presentations.set(machine, describeSpaces(members.map(row => row.w), new Map(members.map(row => [row.w.id, row.g?.name]))));
    }
    this.rowIndexes.clear();
    const dragIndex = this.pressed === null ? -1 : sp.findIndex(space => space.id === this.pressed);
    const draw = (r, index) => {
      const id = r.w.id;
      this.rowIndexes.set(id, index);
      const entry = presentations.get(r.w.machine ?? null).get(id);
      if (r.w.active) this.activeAt = index;
      if (collapsed) return [this.compact(r, t, entry)];
      const group = this.agentRegistry.get(JSON.stringify([r.w.machine ?? null, id]));
      const pref = treePreference(group && shared(treePreferenceKey(group.spaceKey)));
      const parent = this.row(r, t, entry, group, dragIndex, pref);
      if (!group || !pref.expanded) return [parent];
      if (pref.hierarchy) return [parent, ...this.agentRows(this.hierarchy.get(group.spaceKey) ?? [], t, group)];
      return [parent, ...this.agentRows(sortedAgentRows(group.rows, pref.sort), t, group)];
    };
    // Where the active space's row lands among the children this returns: the list scrolls by its direct
    // children, and machine headers, login notes and loading rows count too.
    this.activeAt = -1;
    let before = 0;
    const remote = [...new Set([...rows.map(r => r.w.machine).filter(Boolean), ...this.machines.map(m => m.name), ...Object.keys(this.reconnecting)])].sort();
    const loading = m => {
      const layout = machines().find(k => k.name === m)?.layout;
      return layout === "loading" || (!layout && this.machines.some(k => k.name === m && k.state === "connected"))
        || spaces().some(s => (s.machine ?? null) === m && !this.shown.has(s.id));
    };
    const loadingRow = m => h_flex().id(`machine-loading-${m ?? "local"}`).h(28).flex_none().px(collapsed ? 0 : 8).items_center().when(collapsed, el => el.justify_center()).text_size(12).text_color(t.dim).child(collapsed ? "…" : "Loading…");
    if (!remote.length) {
      if (loading(null) && !rows.length) return [loadingRow(null)];
      if (!rows.length) return collapsed ? [] : [
        div().id("spaces-empty").px(8).py(6).text_size(12).text_color(t.dim).child("No spaces yet"),
      ];
      const items = [];
      for (const row of rows) items.push(...draw(row, items.length));
      return items;
    }
    const machineNames = [null, ...remote];
    return machineNames.flatMap((m) => {
      const mine = rows.filter((r) => (r.w.machine ?? null) === m);
      const repair = this.reconnecting[m];
      const machine = this.machines.find(k => k.name === m) ?? repair?.machine;
      const connected = !m || machine?.state === "connected";
      const rebuilt = this.rebuilt(machine) || !!repair;
      const login = machine?.state === "needs_login" ? `hc machine login ${m}` : null;
      const folded = this.folded.has(m);
      const icon = svg(`mods/workspace-chrome/${m ? "server" : "monitor"}.svg`).size(13).flex_none();
      const badge = div().absolute().right(-3).bottom(-2).size(6).rounded(3).border_1().border_color(t.chrome).bg(connected ? t.ansi2 : t.dim);
      const head = h_flex().id(`machine-${m ?? "local"}`).h(26).flex_none().px(collapsed ? 0 : 8).gap(7).items_center().text_size(11).text_color(t.dim)
        .when(collapsed, el => el.mt(4).w(RAIL_CELL).justify_center().rounded(6).tooltip(login ? `${m} needs a login: run ${login}. Click for Copy.` : m ? `${m} · ${connected ? "connected" : (machine?.state ?? "asleep").replace(/_/g, " ")}` : "This computer"))
        .cursor_pointer().hover(s => s.bg(t.hover))
        .on_click((_e, cx) => {
          if (collapsed && login) { run("app.settings", { section: "machines" }); return; }
          folded ? this.folded.delete(m) : this.folded.add(m);
          localStorage.setItem("machines.folded", JSON.stringify([...this.folded]));
          cx.notify();
        })
        .when(machine?.keeps_running_after_logout === false, el => el.child(div().id(`machine-logout-${m}`)
          .flex_none().text_color(t.blocked).tooltip("Agents stop when you disconnect. Click for the fix.")
          .on_click((_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "machine-add", kind: "dialog", width: 560 }); }).child("⚠")))
        .when(!collapsed, el => el.child(icon))
        .when(collapsed, el => el.child(div().relative().flex_none().child(icon).when(Boolean(m), el => el.child(badge))))
        .when(!collapsed, el => el.child(div().flex_1().truncate().child(m ?? "This computer"))
          .when(!connected && !rebuilt && !login, el => el.child(div().flex_none().child((machine?.state ?? "asleep").replace(/_/g, " "))))
          .when(rebuilt, el => el.child(h_flex().flex_none().gap(3).items_center()
            .child(div().max_w(140).truncate().child(repair?.error || "rebuilt ·"))
            .child(div().id(`machine-connect-${m}`).text_color(repair?.error ? t.blocked : t.muted)
              .hover(s => s.text_color(t.foreground))
              .tooltip(repair?.error || "This machine was rebuilt or replaced. Click to connect to the new one.")
              .on_click((_e, cx) => { cx.stop_propagation(); this.reconnect(machine, cx); })
              .child(repair?.busy ? "Connecting…" : "Connect"))))
          .when(connected, el => el.child(div().id(`machine-add-${m ?? "local"}`).flex_none().px(4).rounded(4).hover(s => s.bg(t.hover).text_color(t.foreground))
            .on_click((_e, cx) => { cx.stop_propagation(); run("space.new", { machine: m ?? "" }); }).child("+")))
          .child(div().size(6).rounded(3).flex_none().bg(connected ? t.ansi2 : t.dim))
          .child(svg(`mods/workspace-chrome/chevron-${folded ? "right" : "down"}.svg`).size(11).flex_none()));
      const empty = h_flex().id(`machine-new-${m ?? "local"}`).h(28).flex_none().px(collapsed ? 0 : 8).gap(7).items_center().rounded(7)
        .text_size(12).text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
        .on_click(() => run("space.new", { machine: m ?? "" }))
        .when(collapsed, el => el.w(RAIL_CELL).rounded(6).justify_center().tooltip(`New space on ${m ?? "this computer"}`)
          .child(h_flex().size(18).rounded(5).border_1().border_color(t.dim).items_center().justify_center()
            .child(svg("mods/workspace-chrome/plus.svg").size(10))))
        .when(!collapsed, el => el.child(svg("mods/workspace-chrome/plus.svg").size(12)).child("New space there"));
      if (!collapsed && rebuilt) { before += 1; return [head]; }
      const cell = collapsed ? railCell : (el) => el;
      const guidance = !collapsed && login ? [v_flex().px(8).pb(6).gap(3).flex_none()
        .child(div().text_size(11).text_color(t.blocked).child("needs a login: run"))
        .child(h_flex().gap(5).items_center()
          .child(div().flex_1().min_w(0).truncate().tooltip(login).text_size(11).text_color(t.muted).child(login))
          .child(div().id(`machine-login-copy-${m}`).flex_none().px(5).py(2).rounded(4)
            .text_size(11).text_color(t.foreground).bg(t.raised).cursor_pointer().hover(s => s.bg(t.hover))
            .on_click((_e, cx) => { cx.stop_propagation(); cx.write_to_clipboard(login); this.copiedLogin = login; cx.notify(); })
            .child(this.copiedLogin === login ? "Copied" : "Copy")))] : [];
      const items = [cell(head), ...guidance];
      if (!folded) {
        if (!mine.length) items.push(loading(m) ? loadingRow(m) : cell(empty));
        for (const row of mine) items.push(...draw(row, before + items.length));
      }
      before += items.length;
      return items;
    });
  }

  // Only what's unusual, after the name: "herdr \u00b7 spike \u21912 \u21931". The repo or
  // branch goes when the name already says it (a worktree is named after its branch),
  // and master/main go: nearly every space is on one. Keep this tail bounded
  // so the space name gets the rest of the row.
  gitTail(g, tree, w, name, t) {
    const raw = g?.branch ?? w.branch ?? (g ? "detached" : "");
    const same = (a) => a.toLowerCase() === name.toLowerCase();
    const branch = same(raw) || raw === "master" || raw === "main" ? "" : raw;
    const repo = tree || !g?.name || same(g.name) ? "" : g.name;
    const where = [repo, branch].filter(Boolean).join(" \u00b7 ");
    return h_flex()
      .flex_none()
      .gap(5)
      .justify_end()
      .items_center()
      .text_size(11.5)
      .text_color(t.dim)
      .when(Boolean(where), (el) => el.child(div().max_w(88).truncate().child(where)))
      .when(g?.ahead > 0, (el) => el.child(div().flex_none().text_color(t.ansi2).child(`\u2191${g.ahead}`)))
      .when(g?.behind > 0, (el) => el.child(div().flex_none().text_color(t.ansi1).child(`\u2193${g.behind}`)));
  }

  iconStore() {
    return {
      readShared: shared,
      writeShared: setShared,
      readLocal: key => (typeof localStorage !== "undefined" ? localStorage.getItem(key) : null),
      writeLocal: (key, value) => {
        if (typeof localStorage !== "undefined") localStorage.setItem(key, value);
      },
    };
  }

  ensureMaterialsForSpaces(sp) {
    if (checking()) return false;
    let hasNew = false;
    for (const s of sp) {
      const key = spaceIconStorageKey(s);
      if (key && !this.knownIconSpaceKeys.has(key)) {
        hasNew = true;
        break;
      }
    }
    if (!hasNew) return false;
    const res = ensureSpaceMaterials(sp, this.iconStore());
    for (const s of sp) {
      const key = spaceIconStorageKey(s);
      if (key) this.knownIconSpaceKeys.add(key);
    }
    return res.changed;
  }

  openMaterialPicker(w, entry, fill) {
    openOverlay({
      mod: "pixel-mine-spaces",
      kind: "popup",
      width: 348,
      height: 432,
      props: {
        part: "material-picker",
        spaceId: w.id,
        machine: w.machine ?? null,
        spaceName: entry?.fullName || entry?.label || w.name || "Space",
        initial: ([...(entry?.label || w.name || "?")][0]?.toUpperCase() ?? "?"),
        fill,
      },
    });
  }

  spaceIconBadge(w, entry, fill, t) {
    const material = resolveSpaceMaterial(w, this.iconStore());
    const initial = [...entry.label][0]?.toUpperCase() ?? "?";
    const a11yLabel = material
      ? `${material.name} · Click to change Space icon`
      : "Click to choose Space material icon";
    const tip = spaceIconTooltip(material, w.id, this.suppressedTooltipSpaceId);
    return h_flex()
      .id(`space-icon-${w.id}`)
      .size(22)
      .flex_none()
      .rounded(5)
      .items_center()
      .justify_center()
      .cursor_pointer()
      .role("button")
      .when(Boolean(tip), (el) => el.tooltip(tip))
      .accessibility_label(a11yLabel)
      .hover((s) => s.bg(t.hover))
      .on_hover((hovered, cx) => {
        if (!hovered && this.suppressedTooltipSpaceId === w.id) {
          this.suppressedTooltipSpaceId = null;
          cx.notify();
        }
      })
      .on_mouse_down("left", (_e, cx) => {
        cx.stop_propagation();
        this.pressed = null;
        this.over = null;
        if (this.suppressedTooltipSpaceId !== w.id) {
          this.suppressedTooltipSpaceId = w.id;
          cx.notify();
        }
      })
      .on_mouse_up("left", (_e, cx) => {
        cx.stop_propagation();
        this.pressed = null;
        this.over = null;
      })
      .on_mouse_down("right", (_e, cx) => {
        cx.stop_propagation();
        this.menu(w);
      })
      .on_click((_e, cx) => {
        cx.stop_propagation();
        this.suppressedTooltipSpaceId = w.id;
        cx.notify();
        this.openMaterialPicker(w, entry, fill);
      })
      .when(Boolean(material), (el) => el.child(image(material.rowAsset).size(20).flex_none()))
      .when(!material, (el) => el.child(
        h_flex().size(18).flex_none().rounded(5).bg(fill).items_center().justify_center()
          .text_size(10.5).font_bold().text_color("#ffffff").child(initial),
      ));
  }

  materialPickerView() {
    const p = props() ?? {};
    const t = theme();
    const sp = spaces();
    const live = sp.find(s => s.id === p.spaceId && (s.machine ?? null) === (p.machine ?? null))
      ?? sp.find(s => s.id === p.spaceId)
      ?? (p.spaceId ? { id: p.spaceId, machine: p.machine ?? null, name: p.spaceName } : (sp.find(s => s.active) ?? sp[0] ?? null));
    const colors = shared("space.colors") ?? {};
    const color = colors[live?.id] ?? "ansi6";
    const fill = p.fill || (color.startsWith("#") ? color : (MARK[color] ?? t[color]));
    const spaceName = live?.name || p.spaceName || "Space";
    const initial = p.initial || ([...spaceName][0]?.toUpperCase() ?? "?");
    const store = this.iconStore();
    const selected = live ? resolveSpaceMaterial(live, store) : null;
    const close = () => { if (p.overlay) closeOverlay(p.overlay); };
    const applyMaterial = (materialId) => {
      if (live) setSpaceMaterial(live, materialId, store);
      close();
    };
    const applyReset = () => {
      if (live) resetSpaceMaterial(live, store);
      close();
    };
    const applyRandom = () => {
      if (live) assignRandomSpaceMaterial(live, sp, store);
      close();
    };

    const groups = groupedSpaceMaterials().map((group) => v_flex()
      .id(`space-material-group-${group.id}`)
      .flex_none()
      .gap(4)
      .child(div().text_size(10.5).font_semibold().text_color(t.dim).child(group.label))
      .child(h_flex().gap(6).w_full().children(group.materials.map((item) => {
        const active = selected?.id === item.id;
        const focus = this.pickerItemFocus?.get(item.id);
        let tile = h_flex()
          .id(`space-material-${item.id}`)
          .w(48)
          .h(46)
          .flex_none()
          .rounded(7)
          .items_center()
          .justify_center()
          .cursor_pointer()
          .role("button")
          .tooltip(item.name)
          .accessibility_label(active ? `${item.name}, selected` : item.name)
          .bg(active ? t.selected : t.surface)
          .border_1()
          .border_color(active ? t.accent : t.border)
          .hover((s) => s.bg(active ? t.raised : t.hover).border_color(active ? t.accent : t.dim))
          .on_click((_e, cx) => {
            cx.stop_propagation();
            applyMaterial(item.id);
          })
          .on_key_down((event, cx) => {
            if (event.keystroke === "enter" || event.keystroke === "space") {
              cx.stop_propagation();
              applyMaterial(item.id);
            } else if (event.keystroke === "escape") {
              cx.stop_propagation();
              close();
            }
          })
          .child(image(item.pickerAsset).size(32).flex_none());
        if (focus) tile = tile.track_focus(focus).tab_stop(true).focus((s) => s.border_color(t.accent));
        return tile;
      }))));

    let resetBtn = h_flex()
      .id("space-material-reset")
      .flex_1()
      .h(32)
      .px(8)
      .gap(7)
      .rounded(6)
      .items_center()
      .cursor_pointer()
      .role("button")
      .tooltip("Reset to default initial badge")
      .accessibility_label(selected ? "Default / Initial badge" : "Default / Initial badge, selected")
      .bg(!selected ? t.selected : t.surface)
      .border_1()
      .border_color(!selected ? t.accent : t.border)
      .hover((s) => s.bg(!selected ? t.raised : t.hover))
      .on_click((_e, cx) => {
        cx.stop_propagation();
        applyReset();
      })
      .on_key_down((event, cx) => {
        if (event.keystroke === "enter" || event.keystroke === "space") {
          cx.stop_propagation();
          applyReset();
        } else if (event.keystroke === "escape") {
          cx.stop_propagation();
          close();
        }
      })
      .child(h_flex().size(18).flex_none().rounded(5).bg(fill).items_center().justify_center()
        .text_size(10.5).font_bold().text_color("#ffffff").child(initial))
      .child(div().flex_1().min_w(0).truncate().text_size(11.5).font_semibold().text_color(t.foreground).child("Default / Initial"))
      .when(!selected, (el) => el.child(div().flex_none().text_size(10).text_color(t.dim).child("Active")));
    if (this.pickerResetFocus) resetBtn = resetBtn.track_focus(this.pickerResetFocus).tab_stop(true).focus((s) => s.border_color(t.accent));

    let randomBtn = h_flex()
      .id("space-material-random")
      .flex_none()
      .h(32)
      .px(9)
      .gap(5)
      .rounded(6)
      .items_center()
      .justify_center()
      .cursor_pointer()
      .role("button")
      .tooltip("Assign a random material")
      .accessibility_label("Random material")
      .bg(t.surface)
      .border_1()
      .border_color(t.border)
      .text_size(11.5)
      .font_semibold()
      .text_color(t.foreground)
      .hover((s) => s.bg(t.hover).border_color(t.dim))
      .on_click((_e, cx) => {
        cx.stop_propagation();
        applyRandom();
      })
      .on_key_down((event, cx) => {
        if (event.keystroke === "enter" || event.keystroke === "space") {
          cx.stop_propagation();
          applyRandom();
        } else if (event.keystroke === "escape") {
          cx.stop_propagation();
          close();
        }
      })
      .child(shuffleIcon(t.foreground))
      .child("Random");
    if (this.pickerRandomFocus) randomBtn = randomBtn.track_focus(this.pickerRandomFocus).tab_stop(true).focus((s) => s.border_color(t.accent));

    let cancelBtn = h_flex()
      .id("space-material-cancel")
      .flex_none()
      .h(32)
      .px(9)
      .rounded(6)
      .items_center()
      .justify_center()
      .cursor_pointer()
      .role("button")
      .tooltip("Cancel")
      .accessibility_label("Cancel")
      .bg(t.surface)
      .border_1()
      .border_color(t.border)
      .text_size(11.5)
      .text_color(t.muted)
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_click((_e, cx) => {
        cx.stop_propagation();
        close();
      })
      .on_key_down((event, cx) => {
        if (event.keystroke === "enter" || event.keystroke === "space" || event.keystroke === "escape") {
          cx.stop_propagation();
          close();
        }
      })
      .child("Cancel");
    if (this.pickerCancelFocus) cancelBtn = cancelBtn.track_focus(this.pickerCancelFocus).tab_stop(true).focus((s) => s.border_color(t.accent));

    return v_flex()
      .id("space-material-picker")
      .w(348)
      .h(432)
      .p(12)
      .gap(10)
      .rounded(8)
      .border_1()
      .border_color(t.border)
      .bg(t.chrome)
      .text_color(t.foreground)
      .on_key_down((event, cx) => {
        if (event.keystroke === "escape") {
          cx.stop_propagation();
          close();
        }
      })
      .child(h_flex().flex_none().items_center().justify_between().gap(8)
        .child(v_flex().flex_1().min_w(0).gap(1)
          .child(div().text_size(13).font_semibold().text_color(t.foreground).child("Choose Space Icon"))
          .child(div().min_w(0).truncate().text_size(11).text_color(t.muted)
            .child(`${spaceName} · ${selected ? selected.name : "Initial badge"}`)))
        .child(h_flex().id("space-material-close").size(24).flex_none().rounded(5).items_center().justify_center()
          .cursor_pointer().role("button").tooltip("Close").accessibility_label("Close")
          .text_size(12).text_color(t.dim).hover((s) => s.bg(t.hover).text_color(t.foreground))
          .on_click((_e, cx) => { cx.stop_propagation(); close(); })
          .child("✕")))
      .child(v_flex().id("space-material-groups").w_full().flex_1().min_h(0).h(306).gap(10).overflow_y_scrollbar().children(groups))
      .child(h_flex().flex_none().gap(6).items_center().child(resetBtn).child(randomBtn).child(cancelBtn));
  }

  changePreference(spaceKey, patch, cx) {
    const key = treePreferenceKey(spaceKey);
    const raw = shared(key);
    if (raw?.version != null && raw.version !== 1) {
      notify({ title: "Unsupported Space tree preference version", level: "warning" });
      return;
    }
    const current = treePreference(raw);
    const next = { ...current, ...patch };
    if (current.expanded === next.expanded && current.sort === next.sort && current.hierarchy === next.hierarchy) return;
    setShared(key, { version: 1, ...next });
    if (current.hierarchy !== next.hierarchy || next.hierarchy) this.refreshHierarchy(spaces(), panes(), cx);
    cx.notify();
  }

  treeHandle(key) {
    this.visibleTreeHandles.add(key);
    return this.treeHandles.get(key);
  }

  sortControl(group, pref, t) {
    const attention = pref.sort === "attention";
    const label = "Sort: " + (attention ? "Attention First" : "Native Order");
    const stop = (_e, context) => context.stop_propagation();
    const toggle = (e, context) => {
      stop(e, context);
      this.changePreference(group.spaceKey, { sort: attention ? "native" : "attention" }, context);
    };
    const handle = this.treeHandle("sort-" + group.spaceKey);
    return h_flex().id("sort-" + group.spaceKey).size(20).flex_none().items_center().justify_center()
      .when(Boolean(handle), el => el.track_focus(handle).tab_stop(true))
      .rounded(4).border_1().border_color("#00000000").focus(s => s.border_color(t.accent))
      .cursor_pointer().role("button").tooltip(label).accessibility_label(label)
      .text_color(attention ? t.accent : t.muted).hover(s => s.bg(t.hover))
      .on_mouse_down("left", stop).on_mouse_up("left", stop).on_mouse_down("right", stop)
      .on_click(toggle).on_key_down((e, context) => {
        if (e.keystroke === "enter" || e.keystroke === "space") toggle(e, context);
      }).child(attention ? "!" : "\u21c5");
  }

  readHierarchySnapshot(sp, ps) {
    return { spaces: sp, panes: ps, agents: agents(), terminals: terminals(), machines: machines() };
  }

  hierarchyRegistry(snapshot) {
    return projectAgentRegistry(snapshot.spaces, snapshot.agents, snapshot.panes,
      snapshot.terminals, snapshot.machines, monitorCharacter);
  }

  refreshHierarchy(sp, ps, cx) {
    const enabled = sp.map(s => JSON.stringify([s.machine ?? null, s.id]))
      .filter(key => treePreference(shared(treePreferenceKey(key))).hierarchy);
    const enabledSet = new Set(enabled);
    for (const key of this.branchExpansion.keys()) {
      if (!enabledSet.has(key)) this.branchExpansion.delete(key);
    }
    if (!enabled.length) {
      if (this.hierarchy.size) { this.hierarchy = new Map(); cx.notify(); }
      this.hierarchyCounts.clear();
      this.hierarchyInput = null;
      return;
    }
    const snapshot = this.readHierarchySnapshot(sp, ps);
    const registry = this.hierarchyRegistry(snapshot);
    // Fingerprint only projection inputs. Terminal output and geometry are irrelevant.
    const config = enabled.map(key => [key, treePreference(shared(treePreferenceKey(key))).sort]);
    const actual = focused();
    const selected = actual?.terminal;
    const annotations = new Map(snapshot.terminals.map(t => [t.address, terminalDisplayLabels(t.labels)]));
    const signature = JSON.stringify([config, [...registry].map(([key, group]) => [key, group.availability, group.rows]),
      snapshot.terminals.map(t => [t.address, t.parent, t.state, t.status, t.reported, t.reason, t.pid, t.created_ms, t.name, t.report?.app, annotations.get(t.address)]),
      snapshot.panes.map(p => [p.pane,p.tab,p.terminal]), snapshot.agents.map(a => a.address),
      actual?.space, selected, [...this.branchExpansion].map(([key, entries]) => [key, [...entries]])]);
    if (signature === this.hierarchyInput) return;
    const forest = projectNativeAgentHierarchy(registry, snapshot);
    const results = new Map();
    const counts = new Map();
    const records = new Map(snapshot.terminals.map(t => [t.address,t]));
    for (const [key, sort] of config) {
      const group = forest.get(key);
      if (!group) continue;
      const native = registry.get(key);
      let paneLess = 0;
      for (const node of group.nodes.values()) if (node.paneId === null) paneLess++;
      counts.set(key, { total: group.nodes.size, paneLess });
      const expanded = this.branchExpansion.get(key) ?? new Map();
      this.branchExpansion.set(key, expanded);
      for (const [id, incarnation] of expanded) {
        const node = group.nodes.get(id);
        if (!node?.children.length || terminalIncarnation(records.get(node.terminalId)) !== incarnation) expanded.delete(id);
      }
      const rows = new Map(sortedAgentRows(native.rows, sort).map((row, rank) => [row.agentKey, {row, rank}]));
      if (sort === "attention") {
        const order = (a,b) => (rows.get(a)?.rank ?? Infinity) - (rows.get(b)?.rank ?? Infinity) || 0;
        group.roots.sort(order);
        for (const node of group.nodes.values()) node.children.sort(order);
      }
      const selectedKey = actual?.space === native.spaceId && native.machine === null
        ? JSON.stringify([null, selected]) : null;
      results.set(key, hierarchyRows(group, expanded, selectedKey).map(item => {
        const { node } = item;
        const terminal = records.get(node.terminalId);
        const nativeRow = rows.get(node.key)?.row;
        const display = terminal?.name || node.terminalId;
        return { ...nativeRow, agentKey: node.key, terminalId: node.terminalId, paneId: node.paneId,
          spaceKey: key, status: nativeRow?.status ?? node.reportedStatus,
          characterName: nativeRow?.characterName,
          ...annotations.get(node.terminalId),
          terminalName: display, nativeIdentity: terminal?.name || node.terminalId.split("/").at(-1),
          provider: nativeRow?.provider ?? terminal?.report?.app,
          branch: { ...item, childCount: node.children.length },
          incarnation: terminalIncarnation(terminal) };
      }));
    }
    this.hierarchyInput = signature;
    this.hierarchy = results;
    this.hierarchyCounts = counts;
    cx.notify();
  }

  navigateHierarchy(target) {
    this.pendingNavigation = null;
    const snapshot = this.readHierarchySnapshot(spaces(), panes());
    const registry = this.hierarchyRegistry(snapshot);
    const group = projectNativeAgentHierarchy(registry, snapshot).get(target.spaceKey);
    const row = registry.get(target.spaceKey)?.rows.find(item => item.agentKey === target.agentKey);
    const action = treePreference(shared(treePreferenceKey(target.spaceKey))).hierarchy &&
      (!target.paneId || row?.tabId === target.tabId) && hierarchyAction(target, group, snapshot);
    if (!action) {
      notify({ title: "Agent binding unavailable", level: "warning" });
      return;
    }
    try {
      run(...action);
      if (action[0] === "pane.focus") this.pendingNavigation = { ...target, spaceId: registry.get(target.spaceKey).spaceId };
    } catch {
      notify({ title: "Could not open agent terminal", level: "warning" });
    }
  }

  navigateAgent(target) {
    if (target.branch) return this.navigateHierarchy(target);
    this.pendingNavigation = null;
    const ps = panes();
    const live = projectAgentRegistry(spaces(), agents(), ps, terminals(), machines(), () => ({}));
    const group = live.get(target.spaceKey);
    const row = group?.rows.find(r => r.agentKey === target.agentKey);
    if (group?.machine !== null || !row || row.terminalId !== target.terminalId ||
        row.paneId !== target.paneId || row.tabId !== target.tabId ||
        ps.filter(p => p.pane === row.paneId).length !== 1) {
      notify({ title: "Agent pane unavailable", level: "warning" });
      return;
    }
    try {
      run("pane.focus", { pane: row.paneId });
      this.pendingNavigation = { ...row, spaceId: group.spaceId };
    } catch {
      notify({ title: "Could not focus agent pane", level: "warning" });
    }
  }

  disclosure(group, name, t, open) {
    const label = (open ? "Collapse " : "Expand ") + name;
    const stop = (_event, cx) => cx.stop_propagation();
    return h_flex().id("disclose-" + group.spaceKey).w(18).h(22).flex_none().items_center().justify_center()
      .role("button").accessibility_label(label).tooltip(label + " (Left / Right)").cursor_pointer()
      .rounded(4).hover(s => s.bg(t.hover)).text_color(t.muted)
      .on_mouse_down("left", stop).on_mouse_up("left", stop).on_mouse_down("right", stop)
      .on_click((_event, cx) => {
        cx.stop_propagation();
        this.changePreference(group.spaceKey, { expanded: !open }, cx);
      }).child(svg("mods/workspace-chrome/chevron-" + (open ? "down" : "right") + ".svg").size(12));
  }

  agentRows(rows, t, group) {
    const byName = new Map();
    for (const row of rows) {
      const name = (row.characterName || row.displayName || row.terminalName || row.terminalId).trim().toLowerCase();
      if (!byName.has(name)) byName.set(name, []);
      byName.get(name).push(row.agentKey);
    }
    const suffix = new Map();
    for (const keys of byName.values()) {
      if (keys.length > 1) keys.sort().forEach((key, i) => suffix.set(key, i + 1));
    }
    return rows.map(row => this.agentRow(row, t, suffix.get(row.agentKey), group));
  }

  agentRow(agent, t, ordinal, group) {
    const base = agent.characterName || agent.displayName || agent.terminalName || agent.terminalId;
    const name = ordinal ? base + " #" + ordinal : base;
    const size = 26;
    const avatar = ROSTER.some(c => c.id === agent.characterId)
      ? div().relative().size(size).flex_none().overflow_hidden()
        .child(image("mods/pixel-mine/sprites/chibi/" + agent.characterId + "/atlas.png")
          .absolute().left(0).top(0).w(4 * size).h(6 * size))
      : h_flex().size(size).flex_none().rounded(4).items_center().justify_center().bg(t.surface)
        .text_size(10).text_color(t.muted).child(Array.from(base)[0]);
    const status = agent.status[0].toUpperCase() + agent.status.slice(1);
    const metadata = [agent.displayName !== base && agent.displayName,
      agent.nativeIdentity !== base && agent.nativeIdentity, agent.provider, agent.model, agent.effort]
      .filter(Boolean).join(" \u00b7 ");
    const branch = agent.branch;
    const actionHint = branch && (group.machine !== null ? "Remote navigation unavailable"
      : !agent.incarnation ? "Terminal binding unavailable" : agent.paneId ? "Focus pane" : "Peek terminal");
    const label = [name, status, metadata, agent.role && "Role: " + agent.role, actionHint, branch?.hidesSelection && "Contains focused terminal", agent.terminalId].filter(Boolean).join(" \u00b7 ");
    const row = h_flex().id("member-" + agent.agentKey).h(32).flex_none().pl(branch ? 8 + branch.depth * 12 : 25).pr(8).gap(branch ? 4 : 7).items_center()
      .tooltip(label).accessibility_label(label)
      .when(Boolean(branch?.selected), el => el.bg(t.selected))
      .when(Boolean(branch), el => el.child(this.hierarchyConnector(branch, t)))
      .child(branch ? (branch.childCount ? this.hierarchyDisclosure(agent, t) : div().w(27).flex_none())
        : div().w(2).h(23).flex_none().bg(t.border))
      .child(avatar)
      .child(v_flex().min_w(0).flex_1()
        .child(h_flex().items_center().gap(6)
          .child(div().min_w(0).flex_1().truncate().text_size(12).text_color(t.foreground).child(name))
          .when(Boolean(branch && !agent.paneId), el => el.child(div().flex_none().text_size(10)
            .text_color(t.accent).child(group.machine === null && agent.incarnation ? "Peek" : "\u2014")))
          .child(div().flex_none().text_size(10).text_color(treeColor(t, agent.status)).child(status)))
        .child(div().h(13).min_w(0).truncate().text_size(10).text_color(t.muted).child(metadata)));
    if (group?.machine !== null || group.availability !== "ready" || (branch && !agent.incarnation)) return row;
    const id = "member-" + agent.agentKey;
    const handle = this.treeHandle(id);
    return row.when(Boolean(handle), el => el.track_focus(handle).tab_stop(true)).role("button").cursor_pointer()
      .border_1().border_color("#00000000").focus(s => s.border_color(t.accent)).hover(s => s.bg(t.hover))
      .on_mouse_down("left", (_event, context) => {
        context.stop_propagation();
        this.pressedAgent = agent;
      }).on_mouse_up("left", (_event, context) => context.stop_propagation())
      .on_click((_event, context) => {
        context.stop_propagation();
        const down = this.pressedAgent;
        const same = down?.agentKey === agent.agentKey && down.paneId === agent.paneId && down.spaceKey === agent.spaceKey
          && down.incarnation === agent.incarnation;
        this.pressedAgent = null;
        if (same) this.navigateAgent(agent);
      }).on_key_down((event, context) => {
        if (event.keystroke !== "enter") return;
        context.stop_propagation();
        this.navigateAgent(agent);
      });
  }

  hierarchyConnector(branch, t) {
    const connector = div().w(9).h(32).flex_none().relative();
    if (!branch.depth) return connector;
    return connector.tooltip(branch.deep ? "Continued launch hierarchy" : "Native launch child")
      .child(div().absolute().top(0).left(1).w(1).h(16).bg(t.muted))
      .child(div().absolute().top(15).left(1).w(7).h(1).bg(t.muted))
      .when(branch.deep, el => el.child(div().absolute().top(17).left(2).text_size(8)
        .text_color(t.muted).child("\u2026")));
  }

  hierarchyDisclosure(agent, t) {
    const branch = agent.branch;
    const label = (branch.open ? "Collapse " : "Expand ") + branch.childCount
      + (branch.childCount === 1 ? " direct launch child" : " direct launch children")
      + (branch.hidesSelection ? " (contains focused terminal)" : "");
    const id = "branch-" + agent.agentKey;
    const handle = this.treeHandle(id);
    const stop = (_e, cx) => cx.stop_propagation();
    const toggle = (e, cx) => {
      stop(e, cx);
      const expanded = this.branchExpansion.get(agent.spaceKey);
      if (!expanded) return;
      if (expanded.has(agent.agentKey)) expanded.delete(agent.agentKey);
      else expanded.set(agent.agentKey, agent.incarnation);
      this.refreshHierarchy(spaces(), panes(), cx);
    };
    return h_flex().id(id).w(27).h(22).flex_none().items_center().justify_center()
      .when(Boolean(handle), el => el.track_focus(handle).tab_stop(true))
      .role("button").cursor_pointer().tooltip(label).accessibility_label(label)
      .rounded(4).bg(t.surface).text_size(10).text_color(t.accent).focus(s => s.bg(t.hover)).hover(s => s.bg(t.hover))
      .on_mouse_down("left", stop).on_mouse_up("left", stop).on_mouse_down("right", stop)
      .on_click(toggle).on_key_down((e, cx) => {
        if (e.keystroke === "enter" || e.keystroke === "space") toggle(e, cx);
      }).child(svg("mods/workspace-chrome/chevron-" + (branch.open ? "down" : "right") + ".svg").size(9))
      .child(String(branch.childCount))
      .when(branch.hidesSelection, el => el.relative().child(div().absolute().right(1).top(1)
        .size(4).rounded(2).bg(t.accent)));
  }

  hierarchyMode(group, pref, t) {
    const label = pref.hierarchy ? "Disable Hierarchy and return to Classic"
      : "Enable Hierarchy for this Space (native launch parents)";
    const id = "hierarchy-mode-" + group.spaceKey;
    const handle = this.treeHandle(id);
    const stop = (_e, cx) => cx.stop_propagation();
    const toggle = (e, cx) => { stop(e, cx); this.changePreference(group.spaceKey, { hierarchy: !pref.hierarchy }, cx); };
    return h_flex().id(id).size(20).flex_none().items_center().justify_center()
      .when(Boolean(handle), el => el.track_focus(handle).tab_stop(true))
      .role("button").cursor_pointer().tooltip(label).accessibility_label(label)
      .rounded(4).border_1().border_color(pref.hierarchy ? t.accent : t.border)
      .bg(pref.hierarchy ? t.selected : t.surface)
      .text_color(pref.hierarchy ? t.accent : t.foreground).focus(s => s.bg(t.hover)).hover(s => s.bg(t.hover))
      .on_mouse_down("left", stop).on_mouse_up("left", stop).on_mouse_down("right", stop)
      .on_click(toggle).on_key_down((e, cx) => {
        if (e.keystroke === "enter" || e.keystroke === "space") toggle(e, cx);
      }).child(div().w(12).h(12).relative()
      .child(div().absolute().left(2).top(2).w(1).h(9).bg(pref.hierarchy ? t.accent : t.muted))
      .child(div().absolute().left(2).top(4).w(6).h(1).bg(pref.hierarchy ? t.accent : t.muted))
      .child(div().absolute().left(2).top(9).w(6).h(1).bg(pref.hierarchy ? t.accent : t.muted))
      .child(div().absolute().left(8).top(3).size(3).bg(pref.hierarchy ? t.accent : t.muted))
      .child(div().absolute().left(8).top(8).size(3).bg(pref.hierarchy ? t.accent : t.muted)));
  }

  row({ w, i, g, tree }, t, entry, group, fromIndex, pref) {
    const on = w.active;
    const count = pref.hierarchy && this.hierarchyCounts?.get(group?.spaceKey);
    const tooltip = this.spaceTooltip(w, entry);
    const colors = shared("space.colors") ?? {};
    const color = colors[w.id] ?? "ansi6";
    const fill = color.startsWith("#") ? color : (MARK[color] ?? t[color]);
    const row = v_flex()
      .relative()
      .id(`space-${w.id}`)
      .min_w(0)
      .px(8)
      .h(rowHeight({ tree }))
      .flex_none()
      .justify_center()
      .rounded(6)
      .cursor_pointer()
      .when(shouldShowSpaceIconTooltip(w.id, this.suppressedTooltipSpaceId), (el) => el.tooltip(tooltip))
      .accessibility_label(tooltip)
      .when(on, (el) => el.bg(t.selected))
      .hover((s) => s.bg(on ? t.raised : t.hover))
      .when(on, el => el.child(div().absolute().left(0).top(5).bottom(5).w(2).rounded(1).bg(t.accent)))
      .when(this.pressed === w.id && this.over !== w.id, (el) => el.opacity(0.5))
      .when(this.pressed !== null && this.over === w.id && this.pressed !== w.id, (el) => el.child(
        div().absolute().left(0).right(0).h(2).bg(t.accent)
          .when(fromIndex < i, line => line.bottom(0))
          .when(fromIndex > i, line => line.top(0)),
      ))
      .on_mouse_down("left", () => {
        this.pressed = w.id;
        this.over = w.id;
      })
      .on_mouse_move((_e, cx) => {
        const source = spaces().find(s => s.id === this.pressed);
        const over = source && (source.machine ?? null) === (w.machine ?? null) ? w.id : null;
        if (this.pressed !== null && this.over !== over) {
          this.over = over;
          cx.notify();
        }
      })
      .on_mouse_up("left", (_e, cx) => {
        const from = this.pressed;
        const over = this.over;
        this.pressed = null;
        this.over = null;
        if (from !== null && over === w.id && from !== w.id) {
          const index = spaces().findIndex(s => s.id === w.id);
          if (index !== -1) run("space.move", { id: from, index: index + 1 });
        } else if (from === w.id) run("space.select", { id: w.id });
        cx.notify();
      })
      .on_mouse_down("right", () => this.menu(w))
      .child(
        h_flex()
          .gap(6)
          .min_w(0)
          .items_center()
          .when(Boolean(group), el => el.child(this.disclosure(group, entry.label, t, pref.expanded)))
          .when(Boolean(tree), el => el.pl(10).child(svg("mods/workspace-chrome/branch.svg").size(13).flex_none().text_color(t.dim)))
          .when(!tree, el => el.child(this.spaceIconBadge(w, entry, fill, t)))
          .child(div().flex_1().min_w(0).overflow_hidden().whitespace_nowrap().text_ellipsis_middle()
            .text_color(t.foreground).when(on, el => el.font_semibold()).child(entry.label))
          .when(Boolean(entry.suffix), el => el.child(div().max_w(64).flex_none().truncate()
            .text_size(10).text_color(t.dim).child(entry.suffix)))
          .child(this.gitTail(g, tree, w, entry.label, t))
          .when(Boolean(group && pref.expanded), el => el.child(this.sortControl(group, pref, t)).child(this.hierarchyMode(group, pref, t)))
          .when(Boolean(count), el => {
            const title = count.total + " agents in hierarchy: " + (count.total - count.paneLess)
              + " pane-bound, " + count.paneLess + " pane-less. Includes collapsed branches.";
            return el.child(div().flex_none().px(4).rounded(4).bg(t.surface).text_size(10).text_color(t.foreground)
              .tooltip(title).accessibility_label(title).child(count.total + " agents"));
          })
          .children(["working", "idle", "blocked", "error"].filter(status => !pref.hierarchy && group?.counts[status] > 0).map(status => {
            const count = group.counts[status];
            const label = count + " " + status;
            return div().id(group.spaceKey + status).flex_none().text_size(10).font_semibold()
              .tooltip(label).accessibility_label(label).text_color(treeColor(t, status))
              .child(({ working: "\u25b6", idle: "\u25cb", blocked: "\u2016", error: "!" })[status] + count);
          })),
      );
    return this.keyboardTarget(row, w.id, t, group);
  }

  spaceTooltip(w, entry) {
    const status = { blocked: "Needs you", working: "Working", done: "Completed", idle: "Idle" };
    return [entry.fullName || entry.label, entry.suffix, w.machine, w.branch, status[w.status]].filter(Boolean).join(" · ");
  }

  compact({ w, i }, t, entry) {
    const tooltip = this.spaceTooltip(w, entry);
    const material = resolveSpaceMaterial(w, this.iconStore());
    const row = h_flex()
      .id(`space-${w.id}`)
      .relative()
      .w(RAIL_CELL)
      .h(26)
      .rounded(6)
      .justify_center()
      .items_center()
      .tooltip(tooltip)
      .accessibility_label(tooltip)
      .when(w.active, (el) => el.bg(t.selected))
      .when(!w.active, (el) => el.hover((s) => s.bg(t.hover)))
      .on_click(() => run("space.select", { id: w.id }))
      .when(Boolean(material), (el) => el.child(image(material.rowAsset).size(18).flex_none()))
      .when(!material, (el) => el.child(div().text_color(w.active ? t.foreground : t.muted).child(String(i + 1))))
      .child(div().absolute().right(5).text_color(tone(t, w.status)).child(glyph(w.status)));
    return railCell(this.keyboardTarget(row, w.id, t));
  }

  toggleCompact(rowCount) {
    const size = find(layout(), "spaces")?.size;
    const compactPx = spacesPanelHeight(rowCount);
    const savedMode = localStorage.getItem("pixel-mine.spaces-expanded.v1");
    const expanded = savedMode !== "false";
    if (expanded) {
      const saved = Number.isFinite(size?.px) ? String(Math.round(size.px))
        : Number.isFinite(size?.weight) && size.weight > 0 ? "weight:" + size.weight : null;
      if (saved !== null) localStorage.setItem("pixel-mine.spaces-expanded-height.v1", saved);
      run("layout.resize", { id: "spaces", px: compactPx });
    } else {
      run("layout.resize", { id: "spaces", ...spacesExpandedSize(localStorage.getItem("pixel-mine.spaces-expanded-height.v1")) });
    }
    localStorage.setItem("pixel-mine.spaces-expanded.v1", String(!expanded));
  }

  render() {
    if (this.isMaterialPicker) return this.materialPickerView();
    const t = theme();
    const collapsed = narrow();
    const palette = ["ansi6", "ansi3", "ansi4", "ansi5", "ansi2", "ansi1"];
    const sp = spaces();
    const ids = new Set(sp.map(p => p.id));
    const kept = Object.fromEntries(Object.entries(shared("space.colors") ?? {}).filter(([id]) => ids.has(id)));
    let changed = Object.keys(kept).length !== Object.keys(shared("space.colors") ?? {}).length;
    for (const p of sp) {
      if (kept[p.id] || p.name === "~") continue;
      const uses = c => Object.values(kept).filter(v => v === c).length;
      kept[p.id] = palette.reduce((best, c) => uses(c) < uses(best) ? c : best);
      changed = true;
    }
    if (changed) setShared("space.colors", kept);
    const ps = panes();
    this.agentRegistry = projectAgentRegistry(sp, agents(), ps, terminals(), machines(), monitorCharacter);
    this.visibleTreeHandles = new Set();
    const list = this.grouped(t, collapsed, sp, ps);
    // Bring the active space into view when it, or its place in the list, changes; a row already in view stays put.
    const active = sp.find(p => p.active)?.id;
    if (active !== this.revealed) {
      this.revealed = active;
      if (this.activeAt >= 0) this.scroll.scroll_to_item(this.activeAt);
    }
    const spacesIsCompact = localStorage.getItem("pixel-mine.spaces-expanded.v1") === "false";
    const appearance = shared("pixel-mine.appearance.v1");
    const hostWin = typeof window === "function" ? window() : null;
    const transparencySupported = hostWin?.platform !== "windows" || hostWin?.capabilities?.desktopTransparency === true;
    const spacesBg = (transparencySupported && appearance && appearance.enabled === true && Number(appearance.opacity ?? 85) < 100) ? "#00000000" : t.chrome;
    return v_flex().size_full().min_h(0).bg(spacesBg).text_size(13)
      .on_scroll_wheel((e, cx) => {
        if (!e?.modifiers?.control || e.modifiers.alt) return;
        const now = Date.now();
        if (now - (this._lastZoomWheelAt ?? 0) < 90) { cx.stop_propagation(); return; }
        const dy = Number.isFinite(e.delta_lines?.y) && e.delta_lines.y !== 0 ? e.delta_lines.y : (e.delta?.y ?? 0);
        if (!dy) return;
        this._lastZoomWheelAt = now;
        cx.stop_propagation();
        run(dy > 0 ? "app.zoom_in" : "app.zoom_out");
      })
      .child(h_flex().h(31).pl(16).pr(10).items_center().justify_between().text_size(11.5).text_color(t.dim)
        .when(collapsed, el => el.pl(0).pr(0).justify_center())
        .when(!collapsed, el => el.child(h_flex().gap(4).items_center()
          .child("Spaces")
          .child(h_flex().id("space-compact").h(20).px(5).flex_none().items_center().justify_center().rounded(4)
            .track_focus(this.compactFocus).tab_stop(true).border_1().border_color("#00000000")
            .focus(s => s.border_color(t.accent)).hover(s => s.bg(t.hover).text_color(t.foreground))
            .tooltip(spacesIsCompact ? "Expand Spaces panel" : "Compact Spaces panel")
            .accessibility_label(spacesIsCompact ? "Expand Spaces panel" : "Compact Spaces panel")
            .cursor_pointer().text_size(10)
            .on_key_down((event, cx) => {
              if (event.keystroke !== "enter" && event.keystroke !== "space") return;
              cx.stop_propagation();
              this.toggleCompact(sp.length);
            })
            .on_click(() => this.toggleCompact(sp.length))
            .child(spacesIsCompact ? "▾" : "▴"))))
        .child(h_flex().id("space-new").h(24).flex_none().px(7).gap(4).items_center().justify_center().rounded(6)
          .when(collapsed, el => el.w(26).px(0))
          .track_focus(this.newFocus).tab_stop(true).border_1().border_color("#00000000")
          .focus(s => s.border_color(t.accent)).hover(s => s.bg(t.hover).text_color(t.foreground))
          .tooltip("New space").accessibility_label("New space").cursor_pointer()
          .on_key_down((event, cx) => {
            if (event.keystroke !== "enter" && event.keystroke !== "space") return;
            cx.stop_propagation();
            run("space.new");
          })
          .on_click(() => run("space.new")).child(svg("mods/workspace-chrome/plus.svg").size(12))
          .when(!collapsed, el => el.child("New"))))
      .child(v_flex().id("pixel-mine-space-list").flex_1().min_h(0).px(collapsed ? 0 : 8).pb(8).overflow_y_scrollbar().mode("always").track_scroll(this.scroll)
        // A block above (another mod's) growing, or the window resizing, shrinks this list and can push the active space out.
        .on_size_change((_size, cx) => { if (this.activeAt >= 0) { this.scroll.scroll_to_item(this.activeAt); cx.notify(); } })
        .on_mouse_up("left", (_e, cx) => {
          this.pressedAgent = null;
          if (this.pressed === null) return;
          this.pressed = null;
          this.over = null;
          cx.notify();
        })
        .children(list));
  }
}
