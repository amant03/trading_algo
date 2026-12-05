(() => {
  function handleResponse(xhr, onSuccess, onError) {
    const redirectUrl = xhr.getResponseHeader("X-Redirect-To");
    // XHR follows 302 redirects internally, so AJAX redirects use 403 with this header.
    if (redirectUrl) {
      window.location.href = redirectUrl;
      return;
    }
    // nginx rate limit hit, e.g. many companies opened in new tabs at once.
    // Most callers pass no onError, so a chart would otherwise just stay blank.
    if (xhr.status === 429) showRateLimitNotice();
    if (xhr.status === 200) {
      onSuccess(xhr.responseText);
    } else if (onError) {
      onError(xhr.statusText);
    }
  }

  // One notice per page, however many requests were limited.
  function showRateLimitNotice() {
    if (document.getElementById("rate-limit-notice")) return;
    const notice = document.createElement("div");
    notice.id = "rate-limit-notice";
    notice.className = "callout warning";
    notice.style.cssText =
      "position: fixed; bottom: 20px; left: 20px; right: 20px; max-width: 400px; margin-left: auto; z-index: 1000;";
    notice.innerText =
      "Too many requests in a short time, so some sections did not load. Please wait a minute and reload this page.";
    document.body.append(notice);
  }

  function ajax(url, onSuccess, onError) {
    var xhr = new XMLHttpRequest();
    xhr.open("GET", url);
    xhr.onload = () => {
      handleResponse(xhr, onSuccess, onError);
    };
    xhr.onerror = () => {
      onError(xhr.statusText);
    };
    // for is_ajax to work in Django
    xhr.setRequestHeader("X-Requested-With", "XMLHttpRequest");
    xhr.send();
    return xhr;
  }

  function setCookie(name, value, days) {
    var expires = "";
    if (days) {
      const date = new Date();
      date.setTime(date.getTime() + days * 24 * 60 * 60 * 1000);
      expires = `; expires=${date.toUTCString()}`;
    }
    document.cookie = `${name}=${value || ""}${expires}; path=/`;
  }

  function eraseCookie(name) {
    document.cookie = `${name}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:01 GMT;`;
  }

  function getCsrf() {
    // eslint-disable-line no-unused-vars
    return document.cookie.replace(
      /(?:(?:^|.*;\s*)csrftoken\s*=\s*([^;]*).*$)|^.*$/,
      "$1",
    );
  }

  function encodePostData(data) {
    return Object.keys(data)
      .map((key) => {
        var value = data[key];
        if (value === undefined) value = "";
        return `${key}=${encodeURIComponent(value)}`;
      })
      .join("&");
  }

  function ajaxPost(url, data, onSuccess, onError) {
    var xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
    xhr.setRequestHeader("X-CSRFToken", getCsrf());
    xhr.onreadystatechange = function() {
      if (this.readyState !== XMLHttpRequest.DONE) return;
      handleResponse(xhr, onSuccess, onError);
    };
    // for is_ajax to work in Django
    xhr.setRequestHeader("X-Requested-With", "XMLHttpRequest");
    xhr.send(encodePostData(data));
  }

  function ajaxLoad(event, url) {
    var button = event.currentTarget;
    var targetEl = document.querySelector(button.dataset.swap);

    targetEl.classList.remove("highlight");
    ajax(
      url,
      (resp) => {
        setInnerHTML(targetEl, resp);
        targetEl.classList.add("highlight");
      },
      (err) => {
        renderError(button, err);
      },
    );
  }

  function renderError(button, err) {
    // append error message before the targetEl
    var errorEl = document.createElement("div");
    errorEl.classList.add("red");
    errorEl.innerText = err;
    button.parentNode.insertBefore(errorEl, button);
  }

  function ajaxSubmit(event) {
    // FormData.entries is supported only on newer browsers. Thus not part of Utils.
    event.preventDefault();
    var form = event.target;
    var url = form.action;

    // works on new browsers only
    var data = Object.fromEntries(new FormData(form).entries());
    if (event.submitter) {
      data[event.submitter.name] = event.submitter.value;
    }

    var outputEl = document.querySelector(form.dataset.swap) || form;
    outputEl.classList.remove("highlight");
    ajaxPost(
      url,
      data,
      (resp) => {
        setInnerHTML(outputEl, resp);
        outputEl.classList.add("highlight");
      },
      (err) => {
        renderError(form, err);
      },
    );
  }

  function setInnerHTML(el, html) {
    // get already loaded javascript files
    var existingScripts = document.querySelectorAll("script");
    var existingSources = new Set();
    existingScripts.forEach((script) => {
      var src = script.src;
      if (!src) return;
      var srcUrl = new URL(src, document.baseURI).href;
      existingSources.add(srcUrl);
    });

    // update content
    el.innerHTML = html;

    // execute new scripts
    var scripts = el.querySelectorAll("script");
    scripts.forEach((script) => {
      var src = script.src;
      if (!src) {
        const scriptType = script.type.trim().toLowerCase();
        const isJavaScript =
          !scriptType ||
          scriptType === "text/javascript" ||
          scriptType === "application/javascript" ||
          scriptType === "module";
        if (!isJavaScript) return;

        // Re-insert inline script node to execute without using eval.
        const scriptEl = document.createElement("script");
        const scriptAttrs = script.attributes;
        for (let i = 0; i < scriptAttrs.length; i++) {
          const attr = scriptAttrs[i];
          scriptEl.setAttribute(attr.name, attr.value);
        }
        scriptEl.textContent = script.textContent;
        script.parentNode.replaceChild(scriptEl, script);
      } else {
        const srcUrl = new URL(src, document.baseURI).href;
        const alreadyProcessed = existingSources.has(srcUrl);
        if (!alreadyProcessed) {
          // load script
          const scriptEl = document.createElement("script");
          const scriptAttrs = script.attributes;
          for (let i = 0; i < scriptAttrs.length; i++) {
            const attr = scriptAttrs[i];
            scriptEl.setAttribute(attr.name, attr.value);
          }
          document.body.appendChild(scriptEl);
          existingSources.add(srcUrl);
        }
      }
    });
  }

  function resizeIframe(obj) {
    obj.style.height = `${obj.contentWindow.document.body.scrollHeight}px`;
  }

  function dateDelta(period, days) {
    period = new Date(period);
    period.setDate(period.getDate() + days);
    return period;
  }

  function dateFormatter(options) {
    try {
      // Available only on IE11+ and Safari 10+
      return new Intl.DateTimeFormat("en-IN", options);
    } catch (_error) {
      return {
        format: (date) => {
          return date.toDateString();
        },
      };
    }
  }

  function timeSince(value, now = new Date()) {
    const date = new Date(value);
    const seconds = Math.floor((now - date) / 1000);
    // Keep the server fallback for malformed or future timestamps.
    if (!Number.isFinite(seconds) || seconds < 0) return null;
    if (seconds >= 3 * 24 * 60 * 60) {
      return dateFormatter({
        day: "numeric",
        month: "short",
        timeZone: "Asia/Kolkata",
      }).format(date);
    }
    if (seconds >= 24 * 60 * 60) return Math.floor(seconds / (24 * 60 * 60)) + "d";
    if (seconds > 59 * 60) return Math.round(seconds / (60 * 60)) + "h";
    if (seconds > 59) return Math.round(seconds / 60) + "m";
    return seconds + "s";
  }

  function formatTimeSince(root = document, now = new Date()) {
    root.querySelectorAll("time[data-time-since]").forEach((element) => {
      const formatted = timeSince(element.dateTime, now);
      // Invalid or future timestamps retain their server-rendered fallback.
      if (formatted) element.textContent = formatted;
    });
  }

  function startTimeSinceUpdates(root = document) {
    formatTimeSince(root);
    // Re-query on each interval to include timestamps added through AJAX.
    return setInterval(() => formatTimeSince(root), 60 * 1000);
  }

  function isDesktop() {
    return window.screen.width > 992;
  }

  function formatUrl(url, data) {
    // Clone data
    var context = {};
    if (data === undefined) data = {};
    Object.keys(data).forEach((key) => {
      context[key] = data[key];
    });

    // Replace curls
    let parsed = url;
    let curls = parsed.match(/{[^}]+}/g);
    if (curls === null) curls = [];
    for (let i = 0; i < curls.length; i++) {
      const curlyKey = curls[i];
      const key = curlyKey.replace(/{|}/g, "");
      const value = context[key];
      delete context[key];
      if (value === undefined || value === null) {
        parsed = parsed.replace(`${curlyKey}/`, "");
      } else {
        parsed = parsed.replace(curlyKey, value);
      }
    }

    // Remaining context goes into get params
    if (Object.keys(context).length > 0) {
      const params = new URLSearchParams(context);
      parsed = `${parsed}?${params.toString()}`;
    }
    return parsed;
  }

  function getUrls() {
    var urls = {
      searchCompany: "/api/company/search/",
      addCompany: "/api/company/{companyId}/add/{listId}/",
      removeCompany: "/api/company/{companyId}/remove/{listId}/",
      quickRatios: "/api/company/{warehouseId}/quick_ratios/",
      peers: "/api/company/{warehouseId}/peers/",
      compare: "/company/compare/",
      schedules: "/api/company/{companyId}/schedules/",
      searchRatio: "/api/ratio/search/",
      getChartMetric: "/api/company/{companyId}/chart/",
      searchHsCode: "/api/hs/search/",
      tradeData: "/api/hs/{hsCode}/data/",
      ratioGallery: "/ratios/gallery/",
      getSegments: "/api/segments/{companyId}/{section}/{segtype}/",
      addPushSubscription: "/api/notifications/add_push_subscription/",
      companyInSublists: "/api/company/sublists/{companyId}/",
      getShareholders:
        "/api/3/{companyId}/investors/{classification}/{period}/",
      fiiInvestmentData: "/api/fii/",
      notes: "/notebook/{companyId}/",
      notesUpload: "/notebook/upload/",
    };
    return urls;
  }

  function getUrl(name, data) {
    var urls = getUrls();
    var url = urls[name];
    return formatUrl(url, data);
  }

  function searchCompanies(name, processOptions, fts) {
    var args = { q: name, v: 5 };
    if (fts) args.fts = 1;
    var url = getUrl("searchCompany", args);
    return ajax(url, processOptions);
  }

  function searchCompaniesFts(name, processOptions) {
    var fts = 1;
    return searchCompanies(name, processOptions, fts);
  }

  function getChartColors() {
    var bodyColors = getComputedStyle(document.body);
    // Themed colours (dark mode has its own steps) from skeleton.css
    const cssColor = (name) => bodyColors.getPropertyValue(name).trim();
    var chartColors = {
      red: cssColor("--red") || "red",
      price: cssColor("--chart-price") || "purple",
      amber: cssColor("--chart-amber") || "orange",
      teal: cssColor("--chart-teal") || "teal",
      bars: cssColor("--chart-bars") || "lightblue",
      median: cssColor("--chart-median") || "grey",
      ink700: cssColor("--ink-700") || "grey",
      yellow: "rgb(255, 205, 86)",
      green: "rgb(75, 192, 192)",
      blue: "rgb(54, 162, 235)",
      purple: "rgb(153, 102, 255)",
      grey300: "hsl(0, 0%, 85%)",
      dark: "hsl(202, 59%, 23%)",
      light: "hsl(202, 86%, 80%)",
      lightRed: "#f3aeaa",
      lightBlue: "#5cdbf3",
      white: "rgba(255, 255, 255, 0.95)",
      default: "rgba(0, 0, 0, 0.1)",
    };
    chartColors.lightRedBlueGradient = [
      chartColors.lightRed,
      "#5CE6F3",
      chartColors.lightBlue,
    ];
    return chartColors;
  }

  function hideElement(element, addClass, removeClass) {
    if (!addClass && !removeClass) {
      addClass = "hidden";
    }

    setTimeout(() => {
      if (addClass && !element.classList.contains(addClass)) {
        element.classList.add(addClass);
      }
      if (removeClass && element.classList.contains(removeClass)) {
        element.classList.remove(removeClass);
      }
    }, 100);
  }

  function addHideOnEscape(element, addClass, removeClass) {
    if (element.dataset.hasEscapeListener) return;

    document.addEventListener("keydown", (event) => {
      // detect escape key
      if (event.which === 27) {
        hideElement(element, addClass, removeClass);
      }
    });

    // add a data attribute to the element to prevent multiple listeners
    element.dataset.hasEscapeListener = true;
  }

  function addHideOnOutsideClick(element, addClass, removeClass) {
    if (element.dataset.hasOutsideClickListener) return;

    document.addEventListener("click", (event) => {
      // check if the click was outside the element
      if (!element.contains(event.target)) {
        hideElement(element, addClass, removeClass);
      }
    });

    // add data attribute to prevent multiple listeners
    element.dataset.hasOutsideClickListener = true;
  }

  function toggleClass(element, klass) {
    if (typeof element === "string") {
      element = document.querySelector(element);
    }
    if (!element) return;

    if (element.classList.contains(klass)) {
      element.classList.remove(klass);
    } else {
      element.classList.add(klass);
    }
  }

  function localStorageSet(key, value) {
    // user can disable localStorage
    try {
      localStorage.setItem(key, value);
    } catch (_exception) {
      console.log("couldn't save in local storage");
    }
  }

  function localStorageGet(key) {
    // some versions of safari disable localStorage in private mode
    try {
      return localStorage.getItem(key);
    } catch (_exception) {
      return null;
    }
  }

  const HIDDEN_COLUMN_GROUPS_KEY = "hiddenColumnGroups";

  // Named column groups the user hid, e.g. ["key-insights"]
  function getHiddenColumnGroups() {
    return (localStorageGet(HIDDEN_COLUMN_GROUPS_KEY) || "")
      .split(",")
      .filter(Boolean);
  }

  // Shows or hides each group's columns, ticking its checkbox to match
  function showColumnGroups() {
    const hidden = getHiddenColumnGroups();
    document.querySelectorAll("[data-column-group]").forEach((element) => {
      element.hidden = hidden.includes(element.dataset.columnGroup);
    });
    document.querySelectorAll("[data-show-column-group]").forEach((toggle) => {
      const group = toggle.dataset.showColumnGroup;
      // The toggle sits outside the table, which may lack the group, e.g. no Key Insights
      toggle.hidden = !document.querySelector(`[data-column-group="${group}"]`);
      toggle.querySelector("input").checked = !hidden.includes(group);
    });
  }

  // Follows the checkbox, not a flip of storage, which another tab may have changed
  function setColumnGroup(group, shown) {
    const hidden = new Set(getHiddenColumnGroups());
    if (shown) hidden.delete(group);
    else hidden.add(group);
    localStorageSet(HIDDEN_COLUMN_GROUPS_KEY, [...hidden].join(","));
    showColumnGroups();
  }

  function addFormListeners() {
    var forms = document.querySelectorAll("[data-submit-once-form]");
    forms.forEach((form) => {
      var alreadySubmitted = false;
      form.addEventListener("submit", (event) => {
        if (alreadySubmitted) {
          event.preventDefault();
        } else {
          alreadySubmitted = true;
        }
      });
    });
  }

  // scroll tables to right
  function scrollTablesToRight(selector) {
    if (!selector) selector = ".responsive-holder";
    var holders = document.querySelectorAll(selector);
    holders.forEach((holder) => {
      // Lists of companies (screens, constituents) start at the first column
      if (holder.classList.contains("no-scroll-right")) return;
      holder.scrollLeft = holder.scrollWidth;
    });
  }

  // set active tab
  function setActiveTab(event) {
    var selectedOption = event.currentTarget;
    var options = selectedOption
      .closest(".options")
      .querySelectorAll("a,button");

    // set selected option as active
    options.forEach((option) => {
      var targetTabId = option.getAttribute("data-tab-id");
      var targetTabEl = document.getElementById(targetTabId);
      if (!targetTabEl) {
        console.log(`could not find tab with id: ${targetTabId}`);
        return;
      }

      var isSelected = option === selectedOption;
      if (isSelected) {
        option.classList.add("active");
        targetTabEl.classList.remove("hidden");
      } else {
        option.classList.remove("active");
        targetTabEl.classList.add("hidden");
      }
    });
  }

  function showHoverMenu(event) {
    var menu = event.target.closest(".hover-menu");
    if (!menu) return;
    menu.classList.remove("hover-inactive");

    // add outside click listener to menu
    if (!menu.dataset.hasListeners) {
      addHideOnOutsideClick(menu, "hover-inactive");
      menu.dataset.hasListeners = true;
    }
  }

  function addSubmitShortcut(el) {
    el.addEventListener("keydown", (e) => {
      var isMeta = e.metaKey || e.ctrlKey;
      var isEnter = e.keyCode === 13;
      if (isMeta && isEnter) {
        el.inputElement.form.dispatchEvent(new Event("submit"));
      }
    });
  }

  // handle show more sections
  function handleShowMore(event) {
    var box = event.target.closest(".show-more-box");
    box.style.flexBasis = "auto";
    box.classList.add("highlight");
    event.target.classList.add("hidden");
  }

  function checkAndAddShowMoreButton(boxEl) {
    var isOverflowing = boxEl.scrollHeight > boxEl.clientHeight;

    if (isOverflowing) {
      // add show more button if needs scrolling after flex-basis
      const showMoreButton = document.createElement("button");
      showMoreButton.classList.add("a");
      showMoreButton.classList.add("show-more-button");
      showMoreButton.addEventListener("click", handleShowMore);
      showMoreButton.setAttribute("aria-label", "show more");

      const icon = document.createElement("i");
      icon.classList.add("icon-down");
      icon.classList.add("ink-600");
      showMoreButton.appendChild(icon);

      boxEl.appendChild(showMoreButton);
    } else {
      // remove flex-basis and grow if needs no scroll
      boxEl.style.flexBasis = "auto";
      boxEl.style.flexGrow = "0";
    }
  }

  function setupShowMoreBoxes() {
    var boxes = document.querySelectorAll(".show-more-box");
    boxes.forEach((box) => {
      checkAndAddShowMoreButton(box);
    });
  }

  // toggle dropdown menu
  function toggleDropdown(event) {
    var button = event.currentTarget;
    var menu = button.closest(".dropdown-menu");
    addHideOnOutsideClick(menu, null, "open");
    addHideOnEscape(menu, null, "open");
    toggleClass(menu, "open");
  }

  // Plays the HLS stream of a <details> holding an <audio>, when opened. Safari
  // and Chrome play HLS natively; others get hls.js 1.7.3 (light build).
  function playHls(details) {
    var audio = details.querySelector("audio");
    var play = () => audio.play().catch(() => {});
    if (!details.open) return audio.pause();
    if (audio.dataset.ready) return play();
    audio.dataset.ready = "1";
    // Count a listen once per player, when it first opens
    if (window.plausible) {
      plausible("Concall Listen", { props: { source: details.dataset.source } });
    }

    // Recordings are plain audio files, which every browser plays
    var isHls = audio.dataset.src.includes(".m3u8");
    if (!isHls || audio.canPlayType("application/vnd.apple.mpegurl")) {
      audio.src = audio.dataset.src;
      return play();
    }
    var attach = () => {
      var hls = new Hls();
      hls.loadSource(audio.dataset.src);
      hls.attachMedia(audio);
      play();
    };
    if (window.Hls) return attach();
    // The first stream opened on the page loads hls.js
    var script = document.createElement("script");
    script.src = audio.dataset.hls;
    script.onload = attach;
    document.head.appendChild(script);
  }

  function setupUtils() {
    window.Utils = {
      ajax: ajax,
      ajaxPost: ajaxPost,
      ajaxLoad: ajaxLoad,
      ajaxSubmit: ajaxSubmit,
      setInnerHTML: setInnerHTML,
      renderError: renderError,
      setCookie: setCookie,
      eraseCookie: eraseCookie,
      getUrl: getUrl,
      getCsrf: getCsrf,
      searchCompanies: searchCompanies,
      searchCompaniesFts: searchCompaniesFts,
      // Read on each use, so charts redrawn after a theme switch get its colours
      get chartColors() {
        return getChartColors();
      },
      resizeIframe: resizeIframe,
      dateDelta: dateDelta,
      dateFormatter: dateFormatter,
      formatTimeSince: formatTimeSince,
      startTimeSinceUpdates: startTimeSinceUpdates,
      isDesktop: isDesktop,
      addHideOnEscape: addHideOnEscape,
      addHideOnOutsideClick: addHideOnOutsideClick,
      toggleClass: toggleClass,
      localStorageGet: localStorageGet,
      localStorageSet: localStorageSet,
      // Call once a table with named column groups renders
      showColumnGroups: showColumnGroups,
      setColumnGroup: setColumnGroup,
      scrollTablesToRight: scrollTablesToRight,
      setActiveTab: setActiveTab,
      showHoverMenu: showHoverMenu,
      addSubmitShortcut: addSubmitShortcut,
      setupShowMoreBoxes: setupShowMoreBoxes,
      toggleDropdown: toggleDropdown,
      playHls: playHls,
    };
    addFormListeners();
  }

  setupUtils();
})();
