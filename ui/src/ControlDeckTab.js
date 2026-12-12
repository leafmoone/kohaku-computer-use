import { computed, defineComponent, h, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { useExtension, useHost } from "@kohakuterrarium/ui-sdk"
import { useI18n } from "./i18n.js"
import { getCuStore } from "./store.js"
import { renderStagePane } from "./StagePane.js"
import { renderInspectorPane } from "./InspectorPane.js"
import {
  MODES,
  buildActionPointMarker,
  buildElementViewBoxPoints,
  filterElements,
  formatDurationSeconds,
  modeBadgeKey,
  statusTone,
} from "./utils.js"

function formatRootOptionLabel(root, t) {
  const dpiPct = Math.round((Number(root.dpi_scale) || 1) * 100)
  const titleText = root.title ? String(root.title) : t("deck.untitled")
  const tags = []
  if (root.kind === "cdp") tags.push(`[${t("deck.tagCdp")}]`)
  if (root.is_foreground) tags.push(`[${t("deck.tagForeground")}]`)
  if (root.is_minimized) tags.push(`[${t("deck.tagMinimized")}]`)
  if (root.is_elevated) tags.push(`[${t("deck.tagElevated")}]`)
  if (root.denylisted) tags.push(`[${t("deck.tagDenylisted")}]`)
  const tagSuffix = tags.length > 0 ? ` ${tags.join(" ")}` : ""
  if (root.kind === "cdp") {
    const cdpMeta = root.url ? String(root.url) : root.exe_name || t("deck.browser")
    return `${root.root_ref} · [CDP] ${titleText} · ${cdpMeta}${tagSuffix}`
  }
  return `${root.root_ref} · ${root.exe_name} · ${titleText} · ${dpiPct}%${tagSuffix}`
}

export default defineComponent({
  name: "KcuControlDeckTab",
  setup() {
    const kt = useExtension()
    const host = useHost()
    const store = getCuStore(kt)
    const { locale, t } = useI18n()

    const selectedRootRef = ref("")
    const elementFilter = ref("")
    const imageLoadFailed = ref(false)

    const currentStatus = computed(() => store.state.status)
    const modeValue = computed(() =>
      currentStatus.value && currentStatus.value.mode ? currentStatus.value.mode : "locked",
    )
    const trippedValue = computed(() => Boolean(currentStatus.value && currentStatus.value.tripped))
    const supportedValue = computed(() =>
      currentStatus.value ? currentStatus.value.supported !== false : true,
    )
    const tone = computed(() => statusTone(modeValue.value, trippedValue.value))
    const stateLabel = computed(() => t(modeBadgeKey(modeValue.value, trippedValue.value)))

    const selectedRoot = computed(() => {
      if (!selectedRootRef.value) return null
      return store.state.roots.find((item) => item.root_ref === selectedRootRef.value) || null
    })

    const selectedState = computed(() => store.state.selectedState)
    const allElements = computed(() =>
      selectedState.value && Array.isArray(selectedState.value.elements)
        ? selectedState.value.elements
        : [],
    )
    const filteredElements = computed(() => filterElements(allElements.value, elementFilter.value))

    const selectedElement = computed(() => {
      if (!store.state.selectedElementRef) return null
      return allElements.value.find((el) => el.ref === store.state.selectedElementRef) || null
    })

    const svgBoxes = computed(() => {
      const detail = selectedState.value
      if (!detail || !detail.has_image || !detail.image_width || !detail.image_height) return []
      return buildElementViewBoxPoints(allElements.value, detail.image_width, detail.image_height)
    })

    const actionMarker = computed(() => {
      const detail = selectedState.value
      if (!detail || !detail.has_image || !detail.image_width || !detail.image_height) return null
      return buildActionPointMarker(detail.last_action_point, detail.image_width, detail.image_height)
    })

    const frameUrl = computed(() => {
      const detail = selectedState.value
      if (!detail || !detail.has_image || !detail.state_id) return ""
      const baseHostUrl = host.value && host.value.url ? host.value.url : ""
      return store.frameUrl(detail.state_id, baseHostUrl)
    })

    const stopStateWatch = watch(
      () => store.state.selectedStateId,
      () => {
        imageLoadFailed.value = false
      },
    )

    const stopRootsWatch = watch(
      () => store.state.roots,
      (roots) => {
        if (!selectedRootRef.value) return
        if (!roots.some((item) => item.root_ref === selectedRootRef.value)) {
          selectedRootRef.value = ""
        }
      },
    )

    onMounted(() => {
      store.enterDeck()
    })

    onBeforeUnmount(() => {
      stopStateWatch()
      stopRootsWatch()
      store.leaveDeck()
    })

    function onRootSelectChange(event) {
      selectedRootRef.value = event && event.target ? String(event.target.value) : ""
    }

    function onFilterInput(event) {
      elementFilter.value = event && event.target ? String(event.target.value) : ""
    }

    function observeCurrentTarget(includeImage) {
      const refArg = selectedRootRef.value || null
      void store.observeTarget(refArg, includeImage)
    }

    function captureFrameForSelectedState() {
      const detail = selectedState.value
      const refArg = detail && detail.root_ref ? detail.root_ref : selectedRootRef.value || null
      void store.observeTarget(refArg, true)
    }

    function toggleForegroundInput() {
      if (!currentStatus.value) return
      void store.setPolicy({
        allow_foreground_input: !currentStatus.value.allow_foreground_input,
      })
    }

    function renderPolicyStrip() {
      const status = currentStatus.value
      const stats = status && status.stats ? status.stats : { observations: 0, actions: 0, blocked: 0 }
      const fgAllowed = status ? status.allow_foreground_input !== false : true
      const idleEnabled = Boolean(status && status.idle_timeout_s > 0)
      const idleSummary = idleEnabled
        ? status.idle_remaining_s !== null && status.idle_remaining_s !== undefined
          ? `${formatDurationSeconds(status.idle_remaining_s)} / ${status.idle_timeout_s}s`
          : `${status.idle_timeout_s}s`
        : t("popover.idleDisabled")
      const workerAlive = Boolean(status && status.worker_alive)
      const hotkeyText = status && status.hotkey ? status.hotkey : "Ctrl+Alt+F12"
      const lease = status && status.active_lease ? status.active_lease : null
      const desktopModelName = store.state.desktopModel
        ? store.state.desktopModel
        : t("settings.desktopModelInherit")
      const desktopEffortName = t(`effort.${store.state.desktopReasoningEffort || "low"}`)

      return h(
        "section",
        { class: "kcu-card kcu-policy-strip", "data-test": "kcu-deck-policy-strip" },
        [
          h("div", { class: "kcu-strip-top" }, [
            h("div", { class: "kcu-strip-title-group" }, [
              h("h1", { class: "kcu-deck-title" }, t("deck.title")),
              h("p", { class: "kcu-deck-subtitle" }, t("deck.subtitle")),
            ]),
            h("div", { class: "kcu-strip-badges" }, [
              h(
                "span",
                {
                  class: `kcu-badge kcu-state-${tone.value}`,
                  "data-test": "kcu-deck-mode-badge",
                },
                stateLabel.value,
              ),
              h(
                "span",
                { class: workerAlive ? "kcu-kpi kcu-kpi-live" : "kcu-kpi" },
                workerAlive ? t("deck.workerLive") : t("deck.workerIdle"),
              ),
              h(
                "span",
                {
                  class:
                    status && status.hotkey_registered
                      ? "kcu-kpi kcu-kpi-live"
                      : status && modeValue.value !== "locked"
                        ? "kcu-kpi kcu-kpi-warn"
                        : "kcu-kpi",
                  "data-test": "kcu-deck-hotkey-kpi",
                },
                `${hotkeyText} · ${
                  status && status.hotkey_registered
                    ? t("popover.hotkeyReady")
                    : modeValue.value === "locked"
                      ? t("deck.hotkeyStandby")
                      : t("popover.hotkeyUnavailable")
                }`,
              ),
              h(
                "span",
                {
                  class: "kcu-kpi",
                  "data-test": "kcu-deck-desktop-model-badge",
                },
                t("deck.desktopModelBadge", {
                  model: desktopModelName,
                  effort: desktopEffortName,
                }),
              ),
              lease
                ? h(
                    "span",
                    { class: "kcu-kpi kcu-kpi-lease" },
                    t("pill.leasePrefix", { name: lease.agent_name || lease.creature_id }),
                  )
                : null,
              status && status.idle_remaining_s !== null && status.idle_remaining_s !== undefined
                ? h(
                    "span",
                    { class: "kcu-kpi" },
                    formatDurationSeconds(status.idle_remaining_s),
                  )
                : null,
            ]),
          ]),
          h("div", { class: "kcu-strip-controls" }, [
            h("div", { class: "kcu-control-group kcu-control-group-mode" }, [
              h("div", { class: "kcu-control-label-stack" }, [
                h("span", { class: "kcu-control-label" }, t("deck.modeLabel")),
                trippedValue.value
                  ? h(
                      "span",
                      { class: "kcu-mode-panic-hint", "data-test": "kcu-deck-panic-hint" },
                      t("deck.lockedByPanicHint"),
                    )
                  : null,
              ]),
              h(
                "div",
                { class: "kcu-mode-segment", role: "group", "aria-label": t("deck.modeLabel") },
                MODES.map((mode) => {
                  const active = !trippedValue.value && modeValue.value === mode
                  const disabledTitle = trippedValue.value
                    ? t("deck.lockedByPanicHint")
                    : !supportedValue.value
                      ? t("deck.unsupportedBanner", {
                          platform: status ? status.platform : "unknown",
                        })
                      : null
                  return h(
                    "button",
                    {
                      key: mode,
                      type: "button",
                      class: active ? `kcu-mode-btn is-active kcu-state-${mode}` : "kcu-mode-btn",
                      "data-test": `kcu-deck-mode-${mode}`,
                      title: disabledTitle,
                      disabled:
                        trippedValue.value || !supportedValue.value || store.state.savingPolicy,
                      onClick: () => void store.setPolicy({ mode }),
                    },
                    t(`mode.${mode}`),
                  )
                }),
              ),
            ]),
            h("div", { class: "kcu-control-group" }, [
              h("span", { class: "kcu-control-label" }, t("deck.foregroundInput")),
              h(
                "button",
                {
                  type: "button",
                  class: fgAllowed ? "kcu-btn kcu-btn-sm kcu-btn-accent" : "kcu-btn kcu-btn-sm kcu-btn-secondary",
                  "data-test": "kcu-deck-fg-toggle",
                  "aria-pressed": String(fgAllowed),
                  disabled: !supportedValue.value || store.state.savingPolicy,
                  onClick: toggleForegroundInput,
                },
                fgAllowed ? t("deck.foregroundOn") : t("deck.foregroundOff"),
              ),
            ]),
            h("div", { class: "kcu-control-group" }, [
              h("label", { class: "kcu-switch-inline" }, [
                h("input", {
                  type: "checkbox",
                  class: "kcu-checkbox",
                  "data-test": "kcu-deck-idle-toggle",
                  checked: idleEnabled,
                  disabled: store.state.savingPolicy || !supportedValue.value,
                  onChange: (event) =>
                    void store.toggleIdleAutoLock(
                      Boolean(event && event.target && event.target.checked),
                    ),
                }),
                h(
                  "span",
                  { class: "kcu-control-label" },
                  `${t("popover.idleLabel")}: ${idleSummary}`,
                ),
              ]),
            ]),
            h("div", { class: "kcu-stats-row" }, [
              h("span", { class: "kcu-stat-chip" }, t("deck.statsObservations", { count: stats.observations })),
              h("span", { class: "kcu-stat-chip" }, t("deck.statsActions", { count: stats.actions })),
              h("span", { class: "kcu-stat-chip" }, t("deck.statsBlocked", { count: stats.blocked })),
            ]),
            h("div", { class: "kcu-strip-actions" }, [
              trippedValue.value
                ? h(
                    "button",
                    {
                      type: "button",
                      class: "kcu-btn kcu-btn-sm kcu-btn-primary",
                      "data-test": "kcu-deck-reset-panic",
                      disabled: store.state.savingPolicy,
                      onClick: () => void store.resetPanic(),
                    },
                    t("deck.resetPanic"),
                  )
                : null,
              h(
                "button",
                {
                  type: "button",
                  class: "kcu-btn kcu-btn-sm kcu-btn-danger",
                  "data-test": "kcu-deck-panic",
                  onClick: () => void store.triggerPanic("deck_emergency_lock"),
                },
                t("deck.emergencyLock"),
              ),
            ]),
          ]),
          !supportedValue.value
            ? h(
                "div",
                { class: "kcu-banner kcu-banner-warn" },
                t("deck.unsupportedBanner", { platform: status ? status.platform : "unknown" }),
              )
            : null,
          trippedValue.value
            ? h(
                "div",
                { class: "kcu-banner kcu-banner-danger" },
                t("deck.trippedBanner", {
                  reason: (status && status.trip_reason) || "emergency_lock",
                }),
              )
            : null,
          store.state.error
            ? h("div", { class: "kcu-banner kcu-banner-danger", "data-test": "kcu-deck-error" }, [
                h("span", null, store.state.error),
                h(
                  "button",
                  {
                    type: "button",
                    class: "kcu-btn kcu-btn-xs kcu-btn-secondary",
                    onClick: store.clearError,
                  },
                  t("deck.dismissError"),
                ),
              ])
            : null,
        ],
      )
    }

    function renderTargetToolbar() {
      const observeDisabled =
        trippedValue.value || !supportedValue.value || store.state.loadingObserve
      return h(
        "section",
        { class: "kcu-card kcu-target-bar", "data-test": "kcu-deck-target-bar" },
        [
          h("div", { class: "kcu-target-row" }, [
            h("label", { class: "kcu-target-label", for: "kcu-root-picker" }, t("deck.targetWindow")),
            h(
              "select",
              {
                id: "kcu-root-picker",
                class: "kcu-select",
                "data-test": "kcu-deck-root-select",
                value: selectedRootRef.value,
                disabled: !supportedValue.value || store.state.loadingRoots,
                onChange: onRootSelectChange,
              },
              [
                h("option", { value: "" }, t("deck.autoForeground")),
                ...store.state.roots.map((root) =>
                  h(
                    "option",
                    { key: root.root_ref, value: root.root_ref },
                    formatRootOptionLabel(root, t),
                  ),
                ),
              ],
            ),
            h("div", { class: "kcu-target-buttons" }, [
              h("label", { class: "kcu-switch-inline" }, [
                h("input", {
                  type: "checkbox",
                  class: "kcu-checkbox",
                  "data-test": "kcu-deck-restore-toggle",
                  checked: Boolean(store.state.restoreOnObserve),
                  disabled: !supportedValue.value || store.state.loadingObserve,
                  onChange: (event) =>
                    store.setRestoreOnObserve(
                      Boolean(event && event.target && event.target.checked),
                    ),
                }),
                h("span", { class: "kcu-control-label" }, t("deck.restoreMinimizedLabel")),
              ]),
              h(
                "button",
                {
                  type: "button",
                  class: "kcu-btn kcu-btn-sm kcu-btn-secondary",
                  "data-test": "kcu-deck-refresh-roots",
                  disabled: !supportedValue.value || store.state.loadingRoots,
                  onClick: () => void store.fetchRoots(),
                },
                t("deck.refreshWindows"),
              ),
              h(
                "button",
                {
                  type: "button",
                  class: "kcu-btn kcu-btn-sm kcu-btn-secondary",
                  "data-test": "kcu-deck-observe-semantic",
                  disabled: observeDisabled,
                  onClick: () => observeCurrentTarget(false),
                },
                store.state.loadingObserve ? t("deck.observing") : t("deck.observeSemantic"),
              ),
              h(
                "button",
                {
                  type: "button",
                  class: "kcu-btn kcu-btn-sm kcu-btn-primary",
                  "data-test": "kcu-deck-observe-frame",
                  disabled: observeDisabled,
                  onClick: () => observeCurrentTarget(true),
                },
                store.state.loadingObserve ? t("deck.observing") : t("deck.observeFrame"),
              ),
            ]),
          ]),
          selectedRoot.value && selectedRoot.value.denylisted
            ? h("div", { class: "kcu-banner kcu-banner-warn" }, t("deck.denylistedNotice"))
            : null,
          store.state.roots.length > 0
            ? h(
                "div",
                { class: "kcu-roots-list", "data-test": "kcu-deck-roots-list" },
                store.state.roots.map((root) => {
                  const isActive = selectedRootRef.value === root.root_ref
                  const isCdp = root.kind === "cdp"
                  return h(
                    "button",
                    {
                      key: root.root_ref,
                      type: "button",
                      class: isActive ? "kcu-root-chip is-active" : "kcu-root-chip",
                      "data-test": `kcu-root-item-${root.root_ref}`,
                      onClick: () => {
                        selectedRootRef.value = root.root_ref
                      },
                    },
                    [
                      h("span", { class: "kcu-root-chip-head" }, [
                        h("span", { class: "kcu-mono-chip" }, root.root_ref),
                        isCdp
                          ? h(
                              "span",
                              {
                                class: "kcu-badge kcu-badge-cdp",
                                "data-test": "kcu-root-cdp-badge",
                              },
                              t("deck.tagCdp"),
                            )
                          : null,
                        h("span", { class: "kcu-root-chip-title" }, root.title || root.exe_name || t("deck.untitled")),
                      ].filter(Boolean)),
                      isCdp && root.url
                        ? h("span", { class: "kcu-root-chip-sub", "data-test": "kcu-root-url" }, root.url)
                        : h(
                            "span",
                            { class: "kcu-root-chip-sub" },
                            `${root.exe_name || "window"} · ${Math.round((Number(root.dpi_scale) || 1) * 100)}%`,
                          ),
                    ],
                  )
                }),
              )
            : null,
        ],
      )
    }

    return () =>
      h("div", { class: "kcu-deck", "data-test": "kcu-deck-root" }, [
        renderPolicyStrip(),
        renderTargetToolbar(),
        h("div", { class: "kcu-deck-stage", "data-test": "kcu-deck-stage" }, [
          renderStagePane({
            store, t, selectedState, selectedElement, svgBoxes, actionMarker,
            frameUrl, imageLoadFailed, trippedValue, supportedValue, captureFrameForSelectedState,
          }),
          renderInspectorPane({
            store, t, locale, selectedState, allElements, filteredElements, elementFilter, onFilterInput,
          }),
        ]),
      ])
  },
})
