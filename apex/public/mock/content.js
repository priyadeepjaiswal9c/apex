"use strict";
(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // src/content.ts
  var require_content = __commonJS({
    "src/content.ts"() {
      var apexWindow = window;
      var FILLABLE_INPUT_TYPES = /* @__PURE__ */ new Set([
        "text",
        "email",
        "tel",
        "url",
        "number",
        "search",
        "date",
        ""
      ]);
      function isVisible(el) {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && getComputedStyle(el).visibility !== "hidden";
      }
      function labelFor(el) {
        if (el.id) {
          const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
          if (label?.textContent?.trim()) return label.textContent.trim();
        }
        const wrapping = el.closest("label");
        if (wrapping?.textContent?.trim()) return wrapping.textContent.trim();
        const aria = el.getAttribute("aria-label");
        if (aria) return aria;
        const labelledBy = el.getAttribute("aria-labelledby");
        if (labelledBy) {
          const text = labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.textContent?.trim() ?? "").join(" ").trim();
          if (text) return text;
        }
        return void 0;
      }
      function collectFields() {
        const fields = [];
        const elements = /* @__PURE__ */ new Map();
        const seenRadioGroups = /* @__PURE__ */ new Set();
        let counter = 0;
        const candidates = document.querySelectorAll("input, textarea, select");
        for (const el of candidates) {
          if (el.disabled || !isVisible(el)) continue;
          if ("readOnly" in el && el.readOnly) continue;
          if (el instanceof HTMLInputElement && el.type === "radio") {
            const group = el.name;
            if (!group || seenRadioGroups.has(group)) continue;
            seenRadioGroups.add(group);
            const radios = [
              ...document.querySelectorAll(
                `input[type="radio"][name="${CSS.escape(group)}"]`
              )
            ];
            const options = radios.map((r) => labelFor(r) ?? r.value).filter(Boolean);
            const key2 = `f${counter++}`;
            fields.push({ key: key2, label: labelFor(el), name: group, type: "radio", options });
            elements.set(key2, radios);
            continue;
          }
          if (el instanceof HTMLInputElement && !FILLABLE_INPUT_TYPES.has(el.type)) continue;
          if (el instanceof HTMLSelectElement) {
            const options = [...el.options].map((o) => o.textContent?.trim() ?? "").filter(Boolean);
            const key2 = `f${counter++}`;
            fields.push({ key: key2, label: labelFor(el), name: el.name || void 0, type: "select", options });
            elements.set(key2, el);
            continue;
          }
          const key = `f${counter++}`;
          fields.push({
            key,
            label: labelFor(el),
            name: el.name || void 0,
            placeholder: el.placeholder || void 0,
            type: el instanceof HTMLTextAreaElement ? "textarea" : el.type,
            maxLength: "maxLength" in el && el.maxLength > 0 && el.maxLength < 1e5 ? el.maxLength : void 0
          });
          elements.set(key, el);
        }
        return { fields, elements };
      }
      function setNativeValue(el, value) {
        const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
        setter ? setter.call(el, value) : el.value = value;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      }
      function highlight(el) {
        el.style.outline = "2px solid #e8b64c";
        el.style.outlineOffset = "1px";
        setTimeout(() => {
          el.style.outline = "";
          el.style.outlineOffset = "";
        }, 6e3);
      }
      function applyValue(target, value) {
        if (!value) return false;
        if (Array.isArray(target)) {
          const match = target.find(
            (r) => (labelFor(r) ?? r.value).trim().toLowerCase() === value.trim().toLowerCase()
          );
          if (!match) return false;
          match.click();
          highlight(match.closest("label") ?? match);
          return true;
        }
        if (target instanceof HTMLSelectElement) {
          const option = [...target.options].find(
            (o) => (o.textContent?.trim() ?? "").toLowerCase() === value.trim().toLowerCase()
          );
          if (!option) return false;
          target.value = option.value;
          target.dispatchEvent(new Event("change", { bubbles: true }));
          highlight(target);
          return true;
        }
        setNativeValue(target, value);
        highlight(target);
        return true;
      }
      async function fillPage(applicationId) {
        const { fields, elements } = collectFields();
        if (fields.length === 0) {
          return { ok: false, error: "No fillable form fields found on this page." };
        }
        const response = await chrome.runtime.sendMessage({
          type: "api",
          path: "/api/fill",
          method: "POST",
          body: {
            fields,
            applicationId: applicationId || void 0,
            url: location.href,
            pageTitle: document.title
          }
        });
        if (!response?.ok) {
          return { ok: false, error: response?.data?.error ?? "Fill request failed" };
        }
        let filled = 0;
        for (const { key, value } of response.data.values) {
          const target = elements.get(key);
          if (target && applyValue(target, value)) filled++;
        }
        return { ok: true, filled, total: fields.length };
      }
      if (!apexWindow.__apexContentLoaded) {
        apexWindow.__apexContentLoaded = true;
        chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
          if (message?.type !== "apex-fill") return;
          fillPage(message.applicationId).then(sendResponse);
          return true;
        });
      }
    }
  });
  require_content();
})();
