import { h } from "vue"
import { formatCoordRect, outcomeTone } from "./utils.js"

export function renderStagePane({
  store, t, selectedState, selectedElement, svgBoxes, actionMarker,
  frameUrl, imageLoadFailed, trippedValue, supportedValue, captureFrameForSelectedState,
}) {
  const detail = selectedState.value
  const el = selectedElement.value

  return h(
    "section",
    { class: "kcu-card kcu-visual-pane", "data-test": "kcu-deck-visual-pane" },
    [
      h("div", { class: "kcu-pane-head" }, [
        h("h2", { class: "kcu-pane-title" }, t("deck.visualTitle")),
        detail
          ? h("div", { class: "kcu-pane-meta" }, [
              h("span", { class: "kcu-mono-chip" }, detail.state_id),
              h(
                "span",
                {
                  class: detail.valid_for_act
                    ? "kcu-badge kcu-state-armed"
                    : "kcu-badge kcu-state-locked",
                },
                detail.valid_for_act ? t("deck.validForAct") : t("deck.staleState"),
              ),
            ])
          : null,
      ]),
      detail
        ? h("div", { class: "kcu-state-subtitle" }, [
            h(
              "span",
              { class: "kcu-state-title-text" },
              `${detail.exe_name || t("deck.browser")} — ${detail.title || t("deck.untitled")}${detail.url ? ` · ${detail.url}` : ""}`,
            ),
            h(
              "span",
              { class: "kcu-state-meta-text" },
              t("deck.stateMeta", {
                epoch: detail.epoch,
                count: detail.element_count,
                dpi: Math.round((Number(detail.dpi_scale) || 1) * 100),
              }),
            ),
          ])
        : null,
      !detail
        ? h("div", { class: "kcu-empty-card" }, [
            h("div", { class: "kcu-empty-title" }, t("deck.emptyStateTitle")),
            h("p", { class: "kcu-empty-hint" }, t("deck.emptyStateHint")),
          ])
        : detail.has_image && detail.image_width > 0 && detail.image_height > 0
          ? h("div", { class: "kcu-stage-wrap" }, [
              h(
                "div",
                {
                  key: detail.state_id,
                  class: "kcu-stage-canvas",
                  "data-test": "kcu-stage-canvas",
                  style: {
                    aspectRatio: `${detail.image_width} / ${detail.image_height}`,
                  },
                },
                [
                  h("img", {
                    class: "kcu-stage-img",
                    "data-test": "kcu-stage-img",
                    src: frameUrl.value,
                    alt: detail.title || detail.state_id,
                    onError: () => {
                      if (detail.state_id === store.state.selectedStateId) imageLoadFailed.value = true
                    },
                    onLoad: () => {
                      if (detail.state_id === store.state.selectedStateId) imageLoadFailed.value = false
                    },
                  }),
                  h(
                    "svg",
                    {
                      class: "kcu-stage-svg",
                      "data-test": "kcu-stage-svg",
                      viewBox: `0 0 ${detail.image_width} ${detail.image_height}`,
                      preserveAspectRatio: "xMidYMid meet",
                    },
                    [
                      ...svgBoxes.value.map((box) => {
                        const isSelected = store.state.selectedElementRef === box.ref
                        const isHovered = store.state.hoveredElementRef === box.ref
                        const cls = [
                          "kcu-svg-box",
                          isSelected ? "is-selected" : "",
                          isHovered ? "is-hovered" : "",
                          box.focused ? "is-focused" : "",
                          !box.enabled ? "is-disabled" : "",
                        ]
                          .filter(Boolean)
                          .join(" ")
                        const labelX = Math.min(box.x, Math.max(0, detail.image_width - 120))
                        const labelY = box.y >= 20 ? box.y - 4 : Math.min(detail.image_height - 4, box.y + 16)
                        return h(
                          "g",
                          {
                            key: box.ref,
                            class: "kcu-svg-box-group",
                            "data-ref": box.ref,
                            onMouseenter: () => store.setHoveredElement(box.ref),
                            onMouseleave: () => store.setHoveredElement(null),
                            onClick: (event) => {
                              if (event && typeof event.stopPropagation === "function") {
                                event.stopPropagation()
                              }
                              store.setSelectedElement(box.ref)
                            },
                          },
                          [
                            h("rect", {
                              class: cls,
                              x: box.x,
                              y: box.y,
                              width: box.width,
                              height: box.height,
                              "vector-effect": "non-scaling-stroke",
                            }),
                            isSelected || isHovered
                              ? h(
                                  "text",
                                  {
                                    class: "kcu-svg-label",
                                    x: labelX,
                                    y: labelY,
                                  },
                                  `${box.ref} · ${box.role}`,
                                )
                              : null,
                          ],
                        )
                      }),
                      actionMarker.value
                        ? h(
                            "g",
                            {
                              class: `kcu-svg-crosshair kcu-outcome-${outcomeTone(actionMarker.value.outcome)}`,
                              "data-test": "kcu-stage-crosshair",
                            },
                            [
                              h("line", {
                                x1: Math.max(0, actionMarker.value.x - 18),
                                y1: actionMarker.value.y,
                                x2: Math.min(detail.image_width, actionMarker.value.x + 18),
                                y2: actionMarker.value.y,
                                "vector-effect": "non-scaling-stroke",
                              }),
                              h("line", {
                                x1: actionMarker.value.x,
                                y1: Math.max(0, actionMarker.value.y - 18),
                                x2: actionMarker.value.x,
                                y2: Math.min(detail.image_height, actionMarker.value.y + 18),
                                "vector-effect": "non-scaling-stroke",
                              }),
                              h("circle", {
                                cx: actionMarker.value.x,
                                cy: actionMarker.value.y,
                                r: "11",
                                fill: "none",
                                "vector-effect": "non-scaling-stroke",
                              }),
                              h("circle", {
                                class: "kcu-crosshair-dot",
                                cx: actionMarker.value.x,
                                cy: actionMarker.value.y,
                                r: "3.5",
                              }),
                              h(
                                "text",
                                {
                                  class: "kcu-svg-crosshair-label",
                                  x: Math.min(detail.image_width - 140, actionMarker.value.x + 14),
                                  y: Math.max(14, actionMarker.value.y - 10),
                                },
                                `${actionMarker.value.action}${actionMarker.value.ref ? ` ${actionMarker.value.ref}` : ""} (${actionMarker.value.outcome})`,
                              ),
                            ],
                          )
                        : null,
                    ],
                  ),
                ],
              ),
              imageLoadFailed.value
                ? h("div", { class: "kcu-banner kcu-banner-warn" }, t("deck.imageLoadError"))
                : null,
            ])
          : h("div", { class: "kcu-empty-card", "data-test": "kcu-semantic-card" }, [
              h("div", { class: "kcu-empty-title" }, t("deck.semanticOnlyTitle")),
              h("p", { class: "kcu-empty-hint" }, t("deck.semanticOnlyHint")),
              h("div", { class: "kcu-semantic-meta" }, [
                h("span", { class: "kcu-kpi" }, formatCoordRect(detail.rect)),
                detail.capture_method
                  ? h("span", { class: "kcu-kpi" }, String(detail.capture_method))
                  : null,
              ]),
              h(
                "button",
                {
                  type: "button",
                  class: "kcu-btn kcu-btn-sm kcu-btn-primary",
                  "data-test": "kcu-capture-frame-btn",
                  disabled: trippedValue.value || !supportedValue.value || store.state.loadingObserve,
                  onClick: captureFrameForSelectedState,
                },
                t("deck.captureFrame"),
              ),
            ]),
      el
        ? h("div", { class: "kcu-selected-strip", "data-test": "kcu-selected-element" }, [
            h("div", { class: "kcu-selected-head" }, [
              h(
                "span",
                { class: "kcu-selected-title" },
                `${t("deck.selectedElementTitle")}: ${el.ref} · ${el.role}${el.name ? ` · ${el.name}` : ""}`,
              ),
              h(
                "button",
                {
                  type: "button",
                  class: "kcu-btn kcu-btn-xs kcu-btn-ghost",
                  onClick: () => store.setSelectedElement(null),
                },
                t("deck.clearSelection"),
              ),
            ]),
            h("div", { class: "kcu-selected-grid" }, [
              h("span", { class: "kcu-kpi" }, `${t("deck.screen")}: ${formatCoordRect(el.rect)}`),
              el.image_rect
                ? h("span", { class: "kcu-kpi" }, `${t("deck.image")}: ${formatCoordRect(el.image_rect)}`)
                : null,
              el.automation_id ? h("span", { class: "kcu-kpi" }, `id: ${el.automation_id}`) : null,
              el.capabilities && el.capabilities.length > 0
                ? h("span", { class: "kcu-kpi" }, el.capabilities.join(", "))
                : null,
              el.value_preview
                ? h("span", { class: "kcu-kpi" }, `${t("deck.value")}: ${el.value_preview}`)
                : null,
            ]),
          ])
        : null,
    ],
  )
}
