/**
 * MintLens web demo — plain JS on top of the bundled verifier.
 * Everything runs in the browser against public BSC RPCs. No keys, no wallet.
 */
(function () {
  var form = document.getElementById("verify-form");
  var addressInput = document.getElementById("address");
  var walletInput = document.getElementById("wallet");
  var btn = document.getElementById("verify-btn");
  var tracePanel = document.getElementById("trace-panel");
  var traceList = document.getElementById("trace");
  var resultPanel = document.getElementById("result");
  var badge = document.getElementById("verdict-badge");
  var factsEl = document.getElementById("facts");
  var reasonsEl = document.getElementById("reasons");
  var checksBody = document.querySelector("#checks tbody");
  var durationEl = document.getElementById("duration");
  var errorEl = document.getElementById("form-error");

  document.querySelectorAll(".examples button").forEach(function (b) {
    b.addEventListener("click", function () {
      addressInput.value = b.getAttribute("data-ca");
      form.requestSubmit();
    });
  });

  function mark(status) {
    return status === "pass" ? "✓" : status === "fail" ? "✕" : status === "warn" ? "⚠" : "–";
  }

  function badgeClass(v) {
    return v === "SAFE" ? "safe" : v === "CAUTION" ? "caution" : v === "AVOID" ? "avoid" : "needs-review";
  }

  function render(report) {
    badge.textContent =
      report.verdict === "SAFE"
        ? "SAFE ✓"
        : report.verdict === "CAUTION"
          ? "CAUTION ⚠"
          : report.verdict === "AVOID"
            ? "AVOID ✕"
            : "NEEDS_REVIEW ?";
    badge.className = badgeClass(report.verdict);

    var facts = [
      ["Contract", report.address],
      ["Name", report.name ? report.name + (report.symbol ? " (" + report.symbol + ")" : "") : "—"],
      ["Standard", report.standard + (report.isProxy ? " (proxy)" : "")],
      ["Price", report.priceBnb !== undefined ? report.priceBnb + " BNB" : "—"],
      [
        "Supply",
        report.totalSupply !== undefined
          ? report.totalSupply + (report.maxSupply !== undefined ? " / " + report.maxSupply : "")
          : "—",
      ],
      ["Mint path", report.primaryMint || "—"],
    ];
    factsEl.innerHTML = facts
      .map(function (f) {
        return "<dt>" + f[0] + "</dt><dd>" + f[1] + "</dd>";
      })
      .join("");

    reasonsEl.innerHTML = report.reasons.map(function (r) { return "<li>" + r + "</li>"; }).join("");
    checksBody.innerHTML = report.checks
      .map(function (c) {
        return "<tr><td>" + mark(c.status) + "</td><td>" + c.label + "</td><td>" + c.evidence + "</td></tr>";
      })
      .join("");
    durationEl.textContent =
      "Verified in " + report.durationMs + "ms, read-only, BNB Smart Chain (chain 56).";
    resultPanel.classList.remove("hidden");
  }

  form.addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var address = addressInput.value.trim();
    if (!/^0x[0-9a-fA-F]{40}$/.test(address)) {
      errorEl.textContent = "Enter a valid BSC contract address (0x + 40 hex chars).";
      errorEl.classList.remove("hidden");
      addressInput.focus();
      return;
    }
    errorEl.classList.add("hidden");
    btn.disabled = true;
    btn.textContent = "Verifying…";
    traceList.innerHTML = "";
    tracePanel.classList.remove("hidden");
    resultPanel.classList.add("hidden");

    var onTrace = function (e) {
      var li = document.createElement("li");
      var t = document.createElement("span");
      t.className = "t";
      t.textContent = String(e.at).padStart(5, " ") + "ms";
      li.appendChild(t);
      li.appendChild(document.createTextNode(e.agent + " · " + e.stage + " — " + e.message));
      traceList.appendChild(li);
    };

    try {
      var opts = { onTrace: onTrace };
      var wallet = walletInput.value.trim();
      if (wallet) opts.wallet = wallet;
      var report = await window.MintLens.verifyMint(address, opts);
      render(report);
    } catch (err) {
      var li = document.createElement("li");
      li.textContent = "error — " + (err && err.message ? err.message : String(err));
      traceList.appendChild(li);
    } finally {
      btn.disabled = false;
      btn.textContent = "Verify mint";
    }
  });
})();
