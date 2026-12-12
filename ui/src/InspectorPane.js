import { h } from "vue"
import { formatCoordRect, formatTimestamp, outcomeTone } from "./utils.js"

function renderCheckedState(value, t) {
  if (value !== "checked" && value !== "unchecked" && value !== "mixed") return null
  return h(
    "span",
    { class: "kcu-badge kcu-checked-state", "data-test": "kcu-checked-state" },
    t(`deck.checkedState.${value}`),
  )
}

export function renderInspectorPane({
  store, t, locale, selectedState, allElements, filteredElements, elementFilter, onFilterInput,
}) {
  const detail = selectedState.value
  const totalEl = allElements.value.length
  const matchedEl = filteredElements.value.length

  return h(
    "section",
    { class: "kcu-inspector-pane", "data-test": "kcu-deck-inspector-pane" },
    [
      h("div", { class: "kcu-card kcu-history-card", "data-test": "kcu-state-history" }, [
        h("div", { class: "kcu-pane-head" }, [
          h("h2", { class: "kcu-pane-title" }, t("deck.stateHistoryTitle")),
          h(
            "button",
            {
              type: "button",
              class: "kcu-btn kcu-btn-xs kcu-btn-secondary",
              disabled: store.state.loadingStates,
              onClick: () => void store.fetchStates(),
            },
            t("deck.refreshStates"),
          ),
        ]),
        store.state.states.length === 0
          ? h("p", { class: "kcu-empty-inline" }, t("deck.noStates"))
          : h(
              "div",
              { class: "kcu-state-pills" },
              store.state.states.map((summary) => {
                const active = store.state.selectedStateId === summary.state_id
                const pending = store.state.pendingStateId === summary.state_id
                const label = [summary.state_id, `e${summary.epoch}`, summary.element_count]
                if (summary.has_image) label.push(t("deck.frameTag"))
                if (pending) label.push(t("deck.stateLoading"))
                return h(
                  "button",
                  {
                    key: summary.state_id,
                    type: "button",
                    class: ["kcu-state-pill", { "is-active": active, "is-pending": pending }],
                    "aria-pressed": String(active),
                    "aria-busy": String(pending),
                    disabled: pending,
                    "data-test": `kcu-state-pill-${summary.state_id}`,
                    onClick: () => void store.selectState(summary.state_id),
                  },
                  label.join(" · "),
                )
              }),
            ),
      ]),
      h("div", { class: "kcu-card kcu-elements-card", "data-test": "kcu-element-inspector" }, [
        h("div", { class: "kcu-pane-head" }, [
          h(
            "h2",
            { class: "kcu-pane-title" },
            t("deck.elementsTitle", { matched: matchedEl, total: totalEl }),
          ),
        ]),
        h("input", {
          type: "search",
          class: "kcu-input",
          "data-test": "kcu-element-filter",
          value: elementFilter.value,
          placeholder: t("deck.filterPlaceholder"),
          disabled: !detail,
          onInput: onFilterInput,
        }),
        h("div", { class: "kcu-table-scroll" }, [
          filteredElements.value.length === 0
            ? h("p", { class: "kcu-empty-inline" }, t("deck.noElements"))
            : h("table", { key: detail.state_id, class: "kcu-table", "data-test": "kcu-element-table" }, [
                h("thead", null, [
                  h("tr", null, [
                    h("th", null, t("deck.colRef")),
                    h("th", null, t("deck.colRole")),
                    h("th", null, t("deck.colName")),
                    h("th", null, t("deck.colCaps")),
                    h("th", null, t("deck.colRect")),
                  ]),
                ]),
                h(
                  "tbody",
                  null,
                  filteredElements.value.map((el) => {
                    const isSelected = store.state.selectedElementRef === el.ref
                    const isHovered = store.state.hoveredElementRef === el.ref
                    const rowCls = [
                      "kcu-el-row",
                      isSelected ? "is-selected" : "",
                      isHovered ? "is-hovered" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")
                    const flags = []
                    if (el.focused) flags.push(t("deck.tagFocused"))
                    if (!el.enabled) flags.push(t("deck.tagDisabled"))
                    if (el.truncated) flags.push(t("deck.tagTruncated"))
                    const indentPx = Math.min(48, Math.max(0, (Number(el.depth) || 0) * 10))
                    return h(
                      "tr",
                      {
                        key: el.ref,
                        class: rowCls,
                        "data-ref": el.ref,
                        onMouseenter: () => store.setHoveredElement(el.ref),
                        onMouseleave: () => store.setHoveredElement(null),
                        onClick: () => store.setSelectedElement(el.ref),
                      },
                      [
                        h(
                          "td",
                          {
                            class: "kcu-mono-cell",
                            style: indentPx > 0 ? { paddingLeft: `${8 + indentPx}px` } : null,
                          },
                          h("button", {
                            type: "button",
                            class: "kcu-element-ref",
                            "data-test": "kcu-element-ref",
                            "aria-pressed": String(isSelected),
                            onClick: (event) => {
                              event.stopPropagation()
                              store.setSelectedElement(el.ref)
                            },
                          }, el.ref),
                        ),
                        h("td", null, [
                          h("span", null, el.role || "--"),
                          renderCheckedState(el.checked_state, t),
                          flags.length > 0
                            ? h("span", { class: "kcu-inline-flags" }, ` [${flags.join(", ")}]`)
                            : null,
                        ]),
                        h("td", { class: "kcu-name-cell" }, [
                          h("div", { class: "kcu-el-name" }, el.name || t("deck.unnamed")),
                          el.automation_id
                            ? h("div", { class: "kcu-el-sub" }, el.automation_id)
                            : null,
                          el.value_preview
                            ? h("div", { class: "kcu-el-sub" }, el.value_preview)
                            : null,
                        ]),
                        h(
                          "td",
                          { class: "kcu-caps-cell" },
                          Array.isArray(el.capabilities) && el.capabilities.length > 0
                            ? el.capabilities.join(", ")
                            : "--",
                        ),
                        h("td", { class: "kcu-mono-cell" }, formatCoordRect(el.rect)),
                      ],
                    )
                  }),
                ),
              ]),
        ]),
      ]),
      h("div", { class: "kcu-card kcu-audit-card", "data-test": "kcu-audit-log" }, [
        h("div", { class: "kcu-pane-head" }, [
          h("h2", { class: "kcu-pane-title" }, t("deck.auditTitle")),
        ]),
        h("div", { class: "kcu-table-scroll kcu-audit-scroll" }, [
          store.state.audit.length === 0
            ? h("p", { class: "kcu-empty-inline" }, t("deck.noAudit"))
            : h("table", { class: "kcu-table" }, [
                h("thead", null, [
                  h("tr", null, [
                    h("th", null, t("deck.colTime")),
                    h("th", null, t("deck.colActor")),
                    h("th", null, t("deck.colEvent")),
                    h("th", null, t("deck.colTarget")),
                    h("th", null, t("deck.colSummary")),
                    h("th", null, t("deck.colOutcome")),
                  ]),
                ]),
                h(
                  "tbody",
                  null,
                  store.state.audit.map((entry) =>
                    h("tr", { key: entry.id }, [
                      h("td", { class: "kcu-mono-cell" }, formatTimestamp(entry.timestamp, locale.value)),
                      h("td", null, entry.actor || "--"),
                      h("td", null, t(`event.${entry.event}`)),
                      h("td", { class: "kcu-target-cell" }, entry.target_title || "--"),
                      h("td", { class: "kcu-summary-cell" }, entry.summary || "--"),
                      h("td", null, [
                        h(
                          "span",
                          { class: `kcu-outcome-pill kcu-tone-${outcomeTone(entry.outcome)}` },
                          t(`outcome.${entry.outcome}`),
                        ),
                      ]),
                    ]),
                  ),
                ),
              ]),
        ]),
      ]),
    ],
  )
}
