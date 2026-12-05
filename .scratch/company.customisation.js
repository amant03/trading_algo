(() => {
  function getInfo() {
    const infoEl = document.getElementById("company-info");
    return {
      companyId: infoEl.getAttribute("data-company-id"),
      warehouseId: infoEl.getAttribute("data-warehouse-id"),
      isConsolidated: infoEl.hasAttribute("data-consolidated"),
      userIsRegistered: infoEl.hasAttribute("data-user-is-registered"),
    };
  }

  function getQuickRatiosUrl(warehouseId) {
    return Utils.getUrl("quickRatios", { warehouseId: warehouseId });
  }

  function updateQuickRatios(html) {
    const topRatios = document.getElementById("top-ratios");
    const quickRatios = topRatios.querySelectorAll(
      '[data-source="quick-ratio"]',
    );
    for (let i = quickRatios.length - 1; i >= 0; --i) {
      quickRatios[i].remove();
    }
    topRatios.insertAdjacentHTML("beforeend", html);
  }

  // Handle quick ratios typeahead
  function addQuickRatio(
    userIsRegistered,
    searchEl,
    warehouseId,
    options,
    index,
  ) {
    if (!userIsRegistered) {
      window.location.href = "/login/";
      return;
    }
    const name = options[index].name;
    searchEl.value = "";
    const quickRatiosUrl = getQuickRatiosUrl(warehouseId);
    Utils.ajaxPost(quickRatiosUrl, { ratio_name: name }, (response) => {
      updateQuickRatios(response);
    });
  }

  function getRatioOptions(term, processOptions) {
    const url = Utils.getUrl("searchRatio", { q: term });
    return Utils.ajax(url, processOptions);
  }

  function setupQuickRatiosSearch(userIsRegistered, warehouseId) {
    const searchEl = document.getElementById("quick-ratio-search");
    if (!searchEl || !warehouseId) return;
    Typeahead(searchEl, getRatioOptions, (options, index) => {
      addQuickRatio(userIsRegistered, searchEl, warehouseId, options, index);
    });
  }

  // Peers table and search
  // Peers added to or removed from the table; all reset when the page reloads.
  const addedPeerIds = new Set();
  const removedPeerIds = new Set();
  let showAllPeers = false;

  function loadPeersTable(onLoaded) {
    const url = Utils.getUrl("peers", { warehouseId: getInfo().warehouseId });
    // Adds also queue the pair for AI scoring. Anonymous visitors get a login
    // redirect, which brings them back to this page.
    const data = {
      added: [...addedPeerIds].join(","),
      removed: [...removedPeerIds].join(","),
      show_all: showAllPeers ? "1" : "",
    };
    Utils.ajaxPost(url, data, (response) => {
      document.getElementById("peers-table-placeholder").innerHTML = response;
      setupPeersTable();
      // Only collapsing passes a scroll-back callback; add/remove/expand omit it
      if (onLoaded) onLoaded();
    });
  }

  // The table comes with the page, and again with each reload
  function setupPeersTable() {
    // Removals while expanded can drop strong peers back to the default set
    if (
      !document.querySelector(
        "#peers-table-placeholder [data-toggle-all-peers]",
      )
    ) {
      showAllPeers = false;
    }
    Utils.showColumnGroups();
    updatePeerActions();
    Typeahead(
      document.getElementById("search-peer-comparison"),
      Utils.searchCompanies,
      addPeer,
    );
  }

  function getPeerCheckboxes() {
    return [
      ...document.querySelectorAll(
        "#peers-table-placeholder [data-select-row]",
      ),
    ];
  }

  function getSelectedPeerIds() {
    return getPeerCheckboxes()
      .filter((box) => box.checked)
      .map((box) => box.closest("tr").dataset.rowCompanyId);
  }

  // The compare page takes the company and up to 7 peers
  const MAX_COMPARED_PEERS = 7;

  // Remove and Compare act on selected peers, so they show only with a selection
  function updatePeerActions() {
    const count = getSelectedPeerIds().length;
    document.querySelector("[data-peer-selection]").hidden = !count;
    // Over the limit, a note replaces the comparison link
    const tooMany = count > MAX_COMPARED_PEERS;
    document.querySelector("[data-peers-comparison]").hidden = tooMany;
    document.querySelector("[data-compare-limit]").hidden = !tooMany;
    // Long tables repeat the header, and its select-all, every 15 rows.
    // count > 0: a table of only the company has nothing to select
    document.querySelectorAll("[data-select-all]").forEach((box) => {
      box.checked = count > 0 && count === getPeerCheckboxes().length;
    });
  }

  // The server leaves removed peers out, so the table and its medians stay whole
  function removeSelectedPeers() {
    getSelectedPeerIds().forEach((id) => {
      addedPeerIds.delete(id);
      removedPeerIds.add(id);
    });
    loadPeersTable();
  }

  function addPeer(options, selected) {
    const companyId = String(options[selected].id);
    // A company already in the table, like the company itself, stays in place
    if (
      document.querySelector(
        `#peers-table-placeholder [data-row-company-id="${companyId}"]`,
      )
    ) {
      return;
    }
    // A removed peer added back
    removedPeerIds.delete(companyId);
    addedPeerIds.add(companyId);
    loadPeersTable();
  }

  // The current company leads; the compare page treats the first as primary.
  function openComparison(companyIds) {
    const companyId = getInfo().companyId;
    const codes = [companyId, ...companyIds.filter((id) => id !== companyId)];
    window.location.href = Utils.getUrl("compare", { codes: codes.join(",") });
  }

  function setupPeersSearch() {
    // The compare page has no peers table, so picking a company compares it
    const placeholder = document.getElementById("peers-table-placeholder");
    if (!placeholder) {
      const search = document.getElementById("search-peer-comparison");
      // Index pages and companies without results have neither
      if (search) {
        Typeahead(search, Utils.searchCompanies, (options, selected) =>
          openComparison([String(options[selected].id)]),
        );
      }
      return;
    }
    setupPeersTable();

    // Table actions arrive with each load, so listen on the placeholder
    placeholder.addEventListener("change", (event) => {
      if (event.target.matches("[data-select-all]")) {
        getPeerCheckboxes().forEach((box) => {
          box.checked = event.target.checked;
        });
      }
      updatePeerActions();
    });
    placeholder.addEventListener("click", (event) => {
      const link = event.target.closest(
        "[data-remove-peers], [data-peers-comparison], [data-toggle-all-peers]",
      );
      // Other clicks, like a company link or a source, keep their default
      if (!link) return;
      event.preventDefault();
      if (link.matches("[data-remove-peers]")) removeSelectedPeers();
      if (link.matches("[data-peers-comparison]")) {
        openComparison(getSelectedPeerIds());
      }
      if (link.matches("[data-toggle-all-peers]")) {
        showAllPeers = link.dataset.toggleAllPeers === "show";
        loadPeersTable(() => {
          // Collapsing a long table can leave the viewport below it on later sections
          if (!showAllPeers) {
            const peers = document.getElementById("peers");
            const top = peers.getBoundingClientRect().top;
            // 90px matches :target's scroll-margin-top below the sticky sub-nav
            if (top < 90) {
              window.scrollTo({ top: window.scrollY + top - 90 });
            }
          }
        });
      }
    });
  }

  // click and expand for schedules
  function _toButton(cell, onclick) {
    const button = document.createElement("button");
    button.classList.add("button-plain");
    button.innerText = `${cell.innerText} `;
    button.setAttribute("onclick", onclick);

    const span = document.createElement("span");
    span.classList.add("blue-icon");
    span.innerText = "+";

    button.appendChild(span);

    // replace cell content with button
    cell.innerText = "";
    cell.appendChild(button);
  }

  function _addTooltip(cell, note) {
    const anchor = document.createElement("span");
    anchor.className = "has-tooltip";
    // Focusable, so a tap shows the tooltip on touch screens
    anchor.tabIndex = 0;
    anchor.innerText = cell.innerText;
    const tooltip = document.createElement("span");
    tooltip.className = "tooltip position-area-top-center";
    tooltip.innerText = note;
    anchor.appendChild(tooltip);
    cell.replaceChildren(anchor);
  }

  function _insertRows(data, target) {
    const table = target.closest("table");
    const parentRow = target.closest("tr");
    let rowIndex = parentRow.rowIndex;
    parentRow.classList.add("strong");

    // Schedule data is keyed like "Mar 2026". Read it from the date key, not
    // the header text, which also carries markers like (S) and 9m.
    const dateElements = table.tHead.querySelectorAll("th:not(.text)");
    const dates = [];
    for (const { dataset } of dateElements) {
      const key = dataset.dateKey;
      dates.push(
        key === "TTM"
          ? key
          : new Date(key).toLocaleString("en-US", {
              month: "short",
              year: "numeric",
              timeZone: "UTC",
            }),
      );
    }

    // Rows under an expanded schedule row form a quieter second-level group
    const isNested = parentRow.hasAttribute("data-schedule");

    // Add Rows
    const rowsAdded = [];
    for (const key of Object.keys(data)) {
      const row = table.insertRow(++rowIndex);
      // same highlight of schedules as the parent
      row.className = parentRow.classList.contains("stripe") ? "stripe" : "";
      row.setAttribute("data-schedule", "");
      if (isNested) row.classList.add("sub-schedule", "font-size-13", "ink-700");
      // add ratio name cell
      const cell = row.insertCell();
      if (key.length < 60) {
        cell.innerText = key;
      } else {
        cell.innerText = `${key.substring(0, 50)}...`;
        cell.title = key;
      }
      cell.className = "text";
      cell.style.paddingLeft = "2.5rem";
      const values = data[key];
      dates.forEach((dt) => {
        let cellContent = values[dt];
        if (cellContent === undefined || cellContent === null) cellContent = "";
        const cell = row.insertCell();
        cell.innerText = cellContent;
        // Extra detail (e.g. the amount behind a %) on hover, or tap via focus
        const note = values.tooltips?.[dt];
        if (cellContent && note) _addTooltip(cell, note);
      });

      // handle extra data
      if (values.setAttributes) {
        for (const k in values.setAttributes) {
          const value = values.setAttributes[k];
          if (k === "class") row.classList.add(value);
          else row.setAttribute(k, value);
        }
      }

      // handle child button
      if (values.isExpandable) _toButton(cell, values.isExpandable);

      rowsAdded.push(row);
    }

    // A line under the last row closes a second-level group
    if (isNested && rowsAdded.length) {
      rowsAdded[rowsAdded.length - 1].classList.add("sub-schedule-last");
    }

    // add info about children to target
    target.setAttribute("data-child-count", rowsAdded.length);
    return rowsAdded;
  }

  function _setExpandButtonState(target, isExpanded) {
    target.removeAttribute("disabled");
    target.querySelector("span").textContent = isExpanded ? "-" : "+";
    const from = isExpanded ? "show" : "hide";
    const to = isExpanded ? "hide" : "show";
    target.setAttribute(
      "onclick",
      target.getAttribute("onclick").replace(from, to),
    );
  }

  function _collapse(target) {
    const childCount = Number.parseInt(
      target.getAttribute("data-child-count") || "0",
      10,
    );
    const table = target.closest("table");
    const parentRow = target.closest("tr");
    parentRow.classList.remove("strong");
    const rowIndex = parentRow.rowIndex;
    for (let i = 0; i < childCount; i++) {
      // first delete all child rows of this row if any
      const row = table.rows[rowIndex + 1];
      const childTarget = row.querySelector("button[data-child-count]");
      if (childTarget) _collapse(childTarget);
      // then delete this row itself
      table.deleteRow(rowIndex + 1);
    }
    _setExpandButtonState(target, false);
    target.removeAttribute("data-child-count");
  }

  function hideSchedule(_parent, _section, target) {
    _collapse(target);
  }

  function _loadRows(url, target, afterInsert) {
    target.setAttribute("disabled", true);
    Utils.ajax(
      url,
      (response) => {
        const rows = _insertRows(JSON.parse(response), target);
        if (afterInsert) {
          afterInsert(rows);
        }
        highlightInsertedRows(rows);
        _setExpandButtonState(target, true);
      },
      (err) => {
        target.removeAttribute("disabled");
        Utils.renderError(target, err);
      },
    );
  }

  function showSchedule(parent, section, target) {
    const info = getInfo();
    const context = {
      companyId: info.companyId,
      parent: parent,
      section: section,
    };
    if (info.isConsolidated) context.consolidated = "";

    _loadRows(Utils.getUrl("schedules", context), target);
  }

  function hideShareholders(_classification, _period, target) {
    _collapse(target);
  }

  function _insertShareholderLinks(rows) {
    rows.forEach((row) => {
      const cell = row.querySelector("td");
      const shareholderName = cell.innerText;
      cell.innerText = "";

      const a = document.createElement("a");
      a.href = row.getAttribute("data-person-url");
      a.classList.add("ink-900", "hover-link");

      const span = document.createElement("span");
      span.innerText = shareholderName;
      a.appendChild(span);

      const i = document.createElement("i");
      i.classList.add("icon-right", "a");
      a.appendChild(i);

      cell.appendChild(a);
    });
  }

  function showShareholders(classification, period, target) {
    const info = getInfo();
    const context = {
      companyId: info.companyId,
      classification: classification,
      period: period,
    };

    _loadRows(
      Utils.getUrl("getShareholders", context),
      target,
      _insertShareholderLinks,
    );
  }

  function setWatchlistListLabel(idx, prefix, suffix) {
    const labelEl = document.querySelector(`[data-idx="${idx}"] span`);
    labelEl.innerText = prefix;
    const suffixEl = document.createElement("span");
    suffixEl.classList.add("ink-700", "strong", "smaller", "highlight");
    suffixEl.style.paddingLeft = "1rem";
    suffixEl.innerText = suffix;
    labelEl.appendChild(suffixEl);
  }

  function handleSublistSelect(initialSublists, checkedSublists) {
    const updatedSublistIds = checkedSublists.map((sublist) => sublist.id);

    const info = getInfo();
    initialSublists.forEach((sublist, idx) => {
      let url;
      let suffix;
      const data = {
        companyId: info.companyId,
        listId: sublist.id,
      };
      const hasNow = updatedSublistIds.includes(sublist.id) ? 1 : 0;
      if (sublist.has_company === hasNow) {
        return;
      }
      if (hasNow) {
        url = Utils.getUrl("addCompany", data);
        suffix = "added";
      } else {
        url = Utils.getUrl("removeCompany", data);
        suffix = "removed";
      }
      Utils.ajaxPost(url, {}, (_response) => {
        setWatchlistListLabel(idx, sublist.name, suffix);
      });
      sublist.has_company = hasNow;
    });
  }

  function loadSublistsBoxes(sublistsEl, companyId) {
    const url = Utils.getUrl("companyInSublists", { companyId: companyId });
    Utils.ajax(url, (response) => {
      const sublists = JSON.parse(response);
      if (!sublists) return;
      const checkedObjects = sublists.filter((sublist) => sublist.has_company);
      const options = {
        checkedObjects: checkedObjects,
        noCheckAll: true,
      };
      const menuEl = ShowAsFilter(sublists, options, (checkedObjects) => {
        handleSublistSelect(sublists, checkedObjects);
      });
      menuEl.classList.add("visible");
      menuEl.style.width = "100%";
      menuEl.style.right = "0";
      sublistsEl.appendChild(menuEl);
    });
  }

  function showSublistOptions(event) {
    const info = getInfo();
    if (!info.userIsRegistered) return;

    const button = event.currentTarget;
    const sublistsEl = document.getElementById("company-in-sublists");
    const icon = button.querySelector("i");

    const hasHiddenClass = sublistsEl.classList.contains("hidden");
    if (hasHiddenClass) {
      icon.classList.remove("icon-down");
      icon.classList.add("icon-cancel");
      sublistsEl.classList.remove("hidden");
    } else {
      icon.classList.add("icon-down");
      icon.classList.remove("icon-cancel");
      sublistsEl.classList.add("hidden");
    }

    const sublistsLoaded = sublistsEl.dataset.loaded;
    if (sublistsLoaded) return;
    sublistsEl.dataset.loaded = true;
    loadSublistsBoxes(sublistsEl, info.companyId);
  }

  // Sales growth rows ship hidden in the cached page; the user's last choice is
  // remembered in this browser and applied on load (like DMA lines in the chart)
  const SALES_GROWTH_KEY = "showSalesGrowth";

  function showSalesGrowth(show) {
    document.querySelectorAll("[data-sales-growth]").forEach((row) => {
      row.hidden = !show;
    });
    document.querySelectorAll("[data-sales-growth-toggle]").forEach((button) => {
      button.querySelector("span").textContent = show ? "-" : "+";
      button.setAttribute("aria-expanded", String(show));
    });
  }

  function toggleSalesGrowth() {
    // Read the state from the page, so it works even when storage is blocked
    const show = document.querySelector("[data-sales-growth]").hidden;
    showSalesGrowth(show);
    Utils.localStorageSet(SALES_GROWTH_KEY, show ? 1 : 0);
  }

  function toggleRows(checkbox, toggleSelector) {
    const rows = document.querySelectorAll(toggleSelector);
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      row.hidden = checkbox.checked;
      if (checkbox.checked) {
        row.classList.remove("highlight");
      } else {
        row.classList.add("highlight");
      }
    }
  }

  function replayClass(element, className) {
    element.classList.remove(className);
    // trigger reflow so animation can replay
    // eslint-disable-next-line no-unused-expressions
    element.offsetWidth;
    element.classList.add(className);
  }

  function highlightInsertedRows(rows) {
    rows.forEach((row) => {
      Array.from(row.cells).forEach((cell) => {
        replayClass(cell, "highlight");
      });
    });
  }

  function highlightNewInsightsColumns(previousTabId, currentTabId) {
    // highlight only newly added date columns on period switch.
    if (!previousTabId || previousTabId === currentTabId) return;

    const currentTabEl = document.getElementById(currentTabId);
    const previousDateKeys = new Set(
      Array.from(
        document.querySelectorAll(`#${previousTabId} thead th[data-date-key]`),
        (header) => header.dataset.dateKey,
      ),
    );
    const newHeaders = Array.from(
      currentTabEl.querySelectorAll("thead th[data-date-key]"),
    ).filter((header) => !previousDateKeys.has(header.dataset.dateKey));

    if (!newHeaders.length) {
      replayClass(currentTabEl, "highlight");
      return;
    }

    const rows = currentTabEl.querySelectorAll("tbody tr");
    newHeaders.forEach((header) => {
      replayClass(header, "highlight");
      const columnIndex = header.cellIndex;
      rows.forEach((row) => {
        replayClass(row.children[columnIndex], "highlight");
      });
    });
  }

  function setInsightsPeriodTogglesEnabled(insightsCard, isEnabled) {
    const periodToggles = insightsCard.querySelectorAll(
      '.options button[data-tab-id]:not([data-tab-id="yearly-insights"])',
    );
    periodToggles.forEach((periodToggle) => {
      periodToggle.disabled = !isEnabled;
    });
  }

  function setInsightsFlagButtonEnabled(insightsCard, isEnabled) {
    const flagButton = insightsCard.querySelector(
      "[data-insights-flag-button]",
    );
    if (flagButton) {
      flagButton.disabled = !isEnabled;
    }
  }

  function getActiveTabId(button) {
    const optionsHolder = button.closest(".options");
    const activeOption = optionsHolder.querySelector(".active");
    return activeOption.dataset.tabId || "";
  }

  function updateInsightsTab(event, options = {}) {
    const button = event.currentTarget;
    const targetEl = document.getElementById(button.dataset.tabId);
    const enablePeriodToggles = options.enablePeriodToggles === true;
    const previousTabId = enablePeriodToggles ? "" : getActiveTabId(button);
    const insightsCard = button.closest("#insights");

    button.disabled = true;

    Utils.ajaxPost(
      button.dataset.url,
      {},
      (response) => {
        Utils.setInnerHTML(targetEl, response);
        if (!enablePeriodToggles) {
          // rebuild event because original event.currentTarget is unreliable in async callbacks.
          const event = { currentTarget: button };
          Utils.setActiveTab(event);
        }

        // enable toggles only when unlock response contains a real table.
        const hasInsightsTable = !!targetEl.querySelector(
          "[data-result-table]",
        );
        if (hasInsightsTable) {
          if (enablePeriodToggles) {
            setInsightsPeriodTogglesEnabled(insightsCard, true);
            setInsightsFlagButtonEnabled(insightsCard, true);
          }
          button.dataset.loaded = "true";
          highlightNewInsightsColumns(previousTabId, button.dataset.tabId);
        } else {
          replayClass(targetEl, "highlight");
        }
        button.disabled = false;
      },
      (err) => {
        Utils.renderError(button, err);
        button.disabled = false;
      },
    );
  }

  function setInsightsTab(event) {
    const button = event.currentTarget;
    if (button.classList.contains("active")) {
      return;
    }

    const previousTabId = getActiveTabId(button);
    if (button.dataset.loaded === "true") {
      Utils.setActiveTab(event);
      highlightNewInsightsColumns(previousTabId, button.dataset.tabId);
      return;
    }

    updateInsightsTab(event);
  }

  function unlockInsights(event) {
    // unlock yearly first, then enable period toggles if allowed.
    updateInsightsTab(event, { enablePeriodToggles: true });
  }

  function getInsightsPeriod(insightsCard) {
    const activeButton = insightsCard.querySelector(
      ".options button.active[data-tab-id]",
    );
    if (!activeButton) {
      return "year";
    }

    const periodByTab = {
      "yearly-insights": "year",
      "quarterly-insights": "quarter",
      "monthly-insights": "month",
    };
    return periodByTab[activeButton.dataset.tabId] || "year";
  }

  function openInsightsFlagModal(event) {
    const button = event.currentTarget;
    const insightsCard = button.closest("#insights");
    const period = getInsightsPeriod(insightsCard);
    const url = new URL(button.dataset.url, window.location.origin);
    url.searchParams.set("period", period);

    const info = getInfo();
    if (info.isConsolidated) {
      url.searchParams.set("is_consolidated", "1");
    }

    // always fetch latest fields for active period.
    if (button.dataset.modalId) {
      const oldModal = document.getElementById(button.dataset.modalId);
      if (oldModal) {
        oldModal.remove();
      }
      delete button.dataset.modalId;
    }

    button.dataset.url = `${url.pathname}${url.search}`;
    Modal.openInModal(event);
  }

  function updateForecastCount(count) {
    const badge = document.querySelector("[data-forecast-count]");
    // Companies without annual results have no Forecaster button.
    if (!badge) return;
    badge.textContent = count ? String(count) : "";
    badge.hidden = !count;
  }

  function forecasterLoadFailed(
    message = "Could not load forecasts. Click Forecast to retry.",
  ) {
    const button = document.getElementById("toggle-forecaster");
    button.disabled = false;
    button.querySelector("[data-forecast-toggle-label]").textContent = "Forecast";
    document.querySelector(button.dataset.swap).replaceChildren();
    const status = document.querySelector("[data-forecast-load-status]");
    status.hidden = false;
    status.textContent = message;
  }

  function openForecaster(event) {
    const button = event.currentTarget;
    // Ignore repeat clicks while the HTML, module or saved forecasts are loading.
    if (button.disabled) return;
    const content = document.querySelector("[data-forecaster-content]");
    // Reopen the loaded component to preserve edits without another request.
    if (content) {
      content.dispatchEvent(new Event("forecaster-open"));
      return;
    }
    // Anonymous readers must log in before loading their forecasts.
    if (!getInfo().userIsRegistered) {
      // The button is shared-cache HTML; derive the return path from this visit instead.
      const loginUrl = new URL(button.dataset.loginUrl, window.location.origin);
      loginUrl.searchParams.set("next", window.location.pathname + window.location.search);
      window.location.href = loginUrl.href;
      return;
    }
    document.querySelector("[data-forecast-load-status]").hidden = true;
    button.disabled = true;
    button.querySelector("[data-forecast-toggle-label]").textContent = "Loading…";
    const request = Utils.ajax(
      button.dataset.tableUrl,
      (html) =>
        Utils.setInnerHTML(document.querySelector(button.dataset.swap), html),
      () => forecasterLoadFailed(
        request.status === 404
          ? "Forecasting is not yet available for this company."
          : undefined,
      ),
    );
    request.timeout = 15000;
    request.ontimeout = request.onerror;
  }

  function setup() {
    const info = getInfo();
    showSalesGrowth(Utils.localStorageGet(SALES_GROWTH_KEY) === "1");
    Utils.scrollTablesToRight();
    // Icons in row labels widen the tables once their font loads (first visit)
    document.fonts.ready.then(() => Utils.scrollTablesToRight());
    // Quick ratios come with the page, so the boxes measure their final space
    Utils.setupShowMoreBoxes("main");
    setupQuickRatiosSearch(info.userIsRegistered, info.warehouseId);
    setupPeersSearch();

    // User-specific counts stay outside the shared financial-results fragment.
    updateForecastCount(
      Number(document.getElementById("company-info").dataset.forecastsCount),
    );
    document.addEventListener("forecaster-count", (event) => {
      updateForecastCount(event.detail.count);
    });

    // The component can also close itself when switching to segments or removing its last column.
    document.addEventListener("forecaster-change", (event) => {
      const button = document.getElementById("toggle-forecaster");
      const open = event.detail.open;
      button.disabled = false;
      button.setAttribute("aria-expanded", String(open));
      button.hidden = open;
      button.querySelector("[data-forecast-toggle-label]").textContent = "Forecast";
      const section = button.closest("#profit-loss");
      section.querySelector("[data-reported-results]").hidden = open;
      // Hide sibling actions without changing the segment buttons' own active-state classes.
      section.querySelectorAll("#forecaster-controls ~ button").forEach((action) => {
        action.hidden = open;
      });
    });

    window.Company = {
      info: info,
      openForecaster: openForecaster,
      forecasterLoadFailed: forecasterLoadFailed,
      showSublistOptions: showSublistOptions,
      hideSchedule: hideSchedule,
      showSchedule: showSchedule,
      hideShareholders: hideShareholders,
      showShareholders: showShareholders,
      toggleRows: toggleRows,
      toggleSalesGrowth: toggleSalesGrowth,
      setInsightsTab: setInsightsTab,
      unlockInsights: unlockInsights,
      openInsightsFlagModal: openInsightsFlagModal,
    };
  }

  setup();
})();
