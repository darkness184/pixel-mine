# Optional terminal labels for Pixel Mine

Native Herdr terminal labels can supply a display alias and a free-text role
for a live agent shown in Pixel Mine's opt-in **Hierarchy** view. Both are
optional. Existing agents work without labels.

| Label | Meaning |
|---|---|
| `pixel-mine.v1.display-name` | Display alias, up to 96 Unicode scalar values. |
| `pixel-mine.v1.role` | Free-text role description, up to 48 Unicode scalar values. |

## Read and update labels

Use the **Herdr Core CLI** (`hc`). These examples were verified with Core
0.1.23 and Desktop 0.1.21. Replace `t7` with the address of the terminal you
intend to annotate. Use `hc ls --json` to find its address, then inspect
the `labels` map returned by `get`:

```sh
hc ls --json
hc get --json t7
```

Set a display alias and a free-text role:

```sh
hc label t7 "pixel-mine.v1.display-name=Index helper"
hc label t7 "pixel-mine.v1.role=Checks generated output"
```

Set the same key again to update it. You can update more than one label
in the same command:

```sh
hc label t7 "pixel-mine.v1.display-name=Output helper" "pixel-mine.v1.role=Checks formatting"
```

Remove labels by giving the keys empty values. Other labels remain intact:

```sh
hc label t7 "pixel-mine.v1.display-name=" "pixel-mine.v1.role="
```

These commands annotate a terminal record. Use a disposable terminal to
try them, or confirm that you are authorized to edit the target's labels.

## How Pixel Mine displays labels

An assigned character name stays primary. The alias appears in the
secondary line with native terminal identity and available provider,
model, or effort information. A worker without a character assignment can
use the alias as its row name. Role text appears in the row tooltip and
accessible label. Narrow rows truncate secondary text; the tooltip
carries the full valid text. Classic, Cards and World retain their
existing presentation.

Pixel Mine trims surrounding whitespace and displays valid label values
as literal text. Empty or invalid values are ignored independently,
including overlong values, control characters, and bidirectional
formatting controls. Unrecognized keys and versions are ignored.
Missing or removed labels restore the existing display.

## Lifecycle and boundaries

Herdr owns terminal labels. Closing Desktop can leave the Core terminal
and its labels alive. A kept terminal can recover at the same address,
with the same labels and creation timestamp, while running a different
process. A finished record can still expose its labels until removal.
Persistent labels therefore do not establish current execution identity.

Names and role labels are descriptive. They neither establish native launch
relationships nor authorize navigation. Declared parents remain deferred.
Pixel Mine uses native launch metadata for hierarchy and current runtime
bindings for focus and explicit Peek. It does not assign tasks, schedule
work, or control agents through labels.
