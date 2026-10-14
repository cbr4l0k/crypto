const diagrams = [
  {
    algorithm: "Diffie-Hellman",
    application: "Key exchange",
    file: "dh_full_protocol.svg",
  },
  {
    algorithm: "DSA",
    application: "Sign / verify",
    file: "dsa_sign_full_protocol.svg",
  },
  {
    algorithm: "EC-ElGamal",
    application: "Encrypt / decrypt",
    file: "ec_elgamal_full_protocol.svg",
  },
  {
    algorithm: "ECDH",
    application: "Key exchange",
    file: "ecdh_full_protocol.svg",
  },
  {
    algorithm: "EdDSA",
    application: "Sign / verify",
    file: "eddsa_full_protocol.svg",
  },
  {
    algorithm: "ElGamal",
    application: "Encrypt / decrypt",
    file: "elgamal_encrypt_full_protocol.svg",
  },
  {
    algorithm: "ElGamal",
    application: "Sign / verify",
    file: "elgamal_sign_full_protocol.svg",
  },
  {
    algorithm: "ML-DSA",
    application: "Sign / verify",
    file: "ml_dsa_full_protocol.svg",
  },
  {
    algorithm: "ML-KEM",
    application: "Key encapsulation",
    file: "ml_kem_full_protocol.svg",
  },
  {
    algorithm: "RSA",
    application: "Encrypt / decrypt",
    file: "rsa_encrypt_full_protocol.svg",
  },
  {
    algorithm: "RSA",
    application: "Sign / verify",
    file: "rsa_sign_full_protocol.svg",
  },
  {
    algorithm: "SLH-DSA",
    application: "Sign / verify",
    file: "slh_dsa_full_protocol.svg",
  },
].sort((a, b) => a.algorithm.localeCompare(b.algorithm) || a.application.localeCompare(b.application));

const algorithmSelect = document.querySelector("#algorithmSelect");
const applicationSelect = document.querySelector("#applicationSelect");
const narrationList = document.querySelector("#narrationList");
const diagramCanvas = document.querySelector("#diagramCanvas");
const diagramTitle = document.querySelector("#diagram-title");
const diagramDescription = document.querySelector("#diagramDescription");

const state = {
  activeDiagram: null,
  activeStep: 0,
  steps: [],
  scrollHandler: null,
};

function unique(values) {
  return [...new Set(values)];
}

function fillSelect(select, values) {
  select.replaceChildren(
    ...values.map((value) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value;
      return option;
    }),
  );
}

function currentDiagram() {
  return diagrams.find(
    (item) => item.algorithm === algorithmSelect.value && item.application === applicationSelect.value,
  );
}

function populateAlgorithms() {
  fillSelect(algorithmSelect, unique(diagrams.map((item) => item.algorithm)));
}

function populateApplications() {
  const available = diagrams
    .filter((item) => item.algorithm === algorithmSelect.value)
    .map((item) => item.application);
  fillSelect(applicationSelect, unique(available));
}

function normalizeText(text) {
  return text.replace(/\s+/g, " ").trim();
}

function isPhaseLabel(node) {
  if (node.tagName.toLowerCase() !== "text") return false;
  const style = node.getAttribute("style") || "";
  const text = normalizeText(node.textContent || "").toLowerCase();
  const knownPhase = [
    "setup",
    "param agreement",
    "independent computation",
    "key distribution",
    "encryption",
    "decryption",
    "signing",
    "verification",
    "encapsulation",
    "decapsulation",
    "exchange",
    "secret derivation",
    "shared secret",
  ].some((phase) => text.includes(phase));

  return style.includes("opacity:0.55") || knownPhase;
}

function isPersistentNode(node) {
  const tag = node.tagName.toLowerCase();
  const text = normalizeText(node.textContent || "");
  if (tag === "line" && node.getAttribute("stroke-dasharray")) return true;
  return tag === "g" && /Alice|Bob/.test(text);
}

function titleCase(text) {
  if (!text) return "Protocol step";
  return text
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function currentContext() {
  const diagram = state.activeDiagram || currentDiagram() || {};
  return {
    algorithm: diagram.algorithm || "the algorithm",
    application: diagram.application || "the protocol",
  };
}

function phaseNarration(phase) {
  const { algorithm, application } = currentContext();
  const normalized = phase.toLowerCase();

  if (normalized.includes("participant")) {
    return `${algorithm} starts by assigning roles and the long-lived material each side needs.`;
  }

  if (normalized.includes("setup") || normalized.includes("keygen") || normalized.includes("key generation")) {
    return `${algorithm} creates the private values and public values used by this ${application.toLowerCase()} flow.`;
  }

  if (normalized.includes("distribution") || normalized.includes("public")) {
    return "Only public material crosses the channel here. Private material stays with its owner.";
  }

  if (normalized.includes("encrypt")) {
    return "The sender combines the message with the receiver's public material, producing ciphertext for transport.";
  }

  if (normalized.includes("decrypt")) {
    return "The receiver uses the private value to reverse the transform and recover the original message.";
  }

  if (normalized.includes("sign")) {
    return "The signer binds the message to private material, producing a signature that can travel with the message.";
  }

  if (normalized.includes("verif")) {
    return "The verifier uses public material to check that the signature matches the message and signer.";
  }

  if (normalized.includes("exchange") || normalized.includes("shared") || normalized.includes("secret")) {
    return "Both sides exchange public contributions and independently arrive at the same shared secret.";
  }

  if (normalized.includes("encapsulation") || normalized.includes("encaps")) {
    return "The sender derives a shared secret and sends a ciphertext that lets the receiver derive the same secret.";
  }

  if (normalized.includes("decapsulation") || normalized.includes("decaps")) {
    return "The receiver opens the encapsulation with private material and reconstructs the shared secret.";
  }

  return `${algorithm} advances the ${application.toLowerCase()} protocol to the next visible operation.`;
}

function collectText(node) {
  return normalizeText(node.textContent || "")
    .replace(/\s+—\s+/g, " - ")
    .replace(/\s*\|\|\s*/g, " || ");
}

function isDecorativeText(node) {
  if (node.tagName.toLowerCase() !== "text") return false;

  const text = collectText(node);

  return (
    /^got it\b/i.test(text) ||
    text.includes("No PS3") ||
    text.includes("X marks the spot") ||
    text.includes("The pen and the discrete log") ||
    text.includes("rendezvous") ||
    text.includes("treasure") ||
    text.includes("Launch authorized")
  );
}

function restyleDiagram(svg) {
  svg.classList.add("line-map-svg");
  svg.querySelectorAll("[style]").forEach((node) => node.removeAttribute("style"));
  svg.querySelectorAll("[mask]").forEach((node) => node.removeAttribute("mask"));

  svg.querySelectorAll("rect").forEach((node) => {
    node.setAttribute("fill", "transparent");
    node.setAttribute("stroke", "rgba(216,216,216,0.76)");
    node.setAttribute("stroke-width", "1.1");
  });

  svg.querySelectorAll("line, path, polyline").forEach((node) => {
    node.setAttribute("fill", "none");
    node.setAttribute("stroke", "rgba(216,216,216,0.72)");
    node.setAttribute("stroke-width", "1.25");
  });

  svg.querySelectorAll("line[stroke-dasharray]").forEach((node) => {
    node.classList.add("lifeline");
    node.setAttribute("stroke", "rgba(216,216,216,0.22)");
    node.setAttribute("stroke-width", "0.75");
  });

  svg.querySelectorAll("text").forEach((node) => {
    node.setAttribute("fill", "rgba(216,216,216,0.86)");
    node.setAttribute("stroke", "none");
    node.setAttribute("font-family", "Helvetica Neue, Helvetica, Arial, sans-serif");
    node.setAttribute("font-size", "10");
    node.setAttribute("font-weight", "500");
  });

  svg.querySelectorAll("g").forEach((group) => {
    const firstText = group.querySelector(":scope > text");
    if (firstText) {
      firstText.classList.add("node-title");
      firstText.setAttribute("font-size", "11");
      firstText.setAttribute("font-weight", "650");
    }
  });

  svg.querySelectorAll("text").forEach((node) => {
    if (isPhaseLabel(node)) {
      node.classList.add("phase-label");
      node.setAttribute("font-size", "9");
      node.setAttribute("font-weight", "600");
    }
  });

  svg.querySelectorAll("marker path").forEach((node) => {
    node.setAttribute("stroke", "rgba(216,216,216,0.72)");
    node.setAttribute("stroke-width", "1.5");
    node.setAttribute("fill", "none");
    node.setAttribute("stroke-linecap", "round");
    node.setAttribute("stroke-linejoin", "round");
  });

  svg.querySelectorAll("line[marker-end], line[marker-start]").forEach((node) => {
    node.setAttribute("marker-end", node.getAttribute("marker-end") || "url(#arrow)");
    node.setAttribute("stroke-linecap", "round");
  });
}

function cleanDiagram(svg) {
  restyleDiagram(svg);

  svg.querySelectorAll("g").forEach((group) => {
    const texts = [...group.querySelectorAll("text")];
    if (texts.length && texts.every((node) => isDecorativeText(node))) {
      group.remove();
    }
  });

  svg.querySelectorAll("text").forEach((node) => {
    if (isDecorativeText(node)) {
      node.style.display = "none";
    }
  });
}

function stepBody(step) {
  return phaseNarration(step.phase);
}

function buildSteps(svg) {
  const children = Array.from(svg.children).filter(
    (node) => !["title", "desc", "defs"].includes(node.tagName.toLowerCase()),
  );

  const persistent = [];
  const steps = [];
  let current = {
    phase: "participants",
    nodes: [],
  };

  for (const node of children) {
    node.classList.add("protocol-node");

    if (isPersistentNode(node) && steps.length === 0 && current.phase === "participants") {
      persistent.push(node);
      node.classList.add("is-persistent");
      continue;
    }

    if (isPhaseLabel(node)) {
      if (current.nodes.length) steps.push(current);
      current = {
        phase: collectText(node) || "step",
        nodes: [node],
      };
      continue;
    }

    current.nodes.push(node);
  }

  if (current.nodes.length) steps.push(current);

  if (!steps.length) {
    steps.push({
      phase: "protocol",
      nodes: children.filter((node) => !persistent.includes(node)),
    });
  }

  return steps.map((step, index) => ({
    ...step,
    index,
    title: titleCase(step.phase),
    body: stepBody(step),
  }));
}

function renderNarration() {
  narrationList.replaceChildren(
    ...state.steps.map((step) => {
      const button = document.createElement("button");
      button.className = "narration-step";
      button.type = "button";
      button.dataset.step = String(step.index);

      const number = document.createElement("span");
      number.className = "step-number";
      number.textContent = String(step.index + 1).padStart(2, "0");

      const content = document.createElement("span");
      const title = document.createElement("span");
      title.className = "step-title";
      title.textContent = step.title;

      const body = document.createElement("span");
      body.className = "step-body";
      body.textContent = step.body;

      content.append(title, body);
      button.append(number, content);
      button.addEventListener("click", () => setActiveStep(step.index, true));
      return button;
    }),
  );
}

function setActiveStep(index, scrollIntoView = false) {
  state.activeStep = Math.max(0, Math.min(index, state.steps.length - 1));

  for (const step of state.steps) {
    for (const node of step.nodes) {
      node.classList.toggle("is-hidden", step.index > state.activeStep);
      node.classList.toggle("is-revealed", step.index < state.activeStep);
      node.classList.toggle("is-active", step.index === state.activeStep);
    }
  }

  document.querySelectorAll(".narration-step").forEach((button) => {
    const stepIndex = Number(button.dataset.step);
    const isActive = stepIndex === state.activeStep;
    button.classList.toggle("is-active", isActive);
    if (isActive && scrollIntoView) {
      button.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  });
}

function syncStepFromNarrationScroll() {
  const items = [...document.querySelectorAll(".narration-step")];
  if (!items.length) return;

  const anchor = narrationList.getBoundingClientRect().top + Math.min(96, narrationList.clientHeight * 0.28);
  let active = 0;

  for (const item of items) {
    if (item.getBoundingClientRect().top <= anchor) {
      active = Number(item.dataset.step);
    }
  }

  setActiveStep(active);
}

function attachNarrationScroll() {
  if (state.scrollHandler) {
    narrationList.removeEventListener("scroll", state.scrollHandler);
  }

  state.scrollHandler = () => window.requestAnimationFrame(syncStepFromNarrationScroll);
  narrationList.addEventListener("scroll", state.scrollHandler, { passive: true });
}

function showError(message) {
  diagramCanvas.innerHTML = `<p class="empty-state">${message}</p>`;
  narrationList.innerHTML = `<p class="empty-state">${message}</p>`;
}

async function loadDiagram() {
  const diagram = currentDiagram();
  if (!diagram) return;

  state.activeDiagram = diagram;
  state.activeStep = 0;
  diagramCanvas.innerHTML = '<p class="empty-state">Loading protocol diagram...</p>';
  narrationList.replaceChildren();

  try {
    const response = await fetch(diagram.file);
    if (!response.ok) throw new Error(`Could not load ${diagram.file}`);

    const markup = await response.text();
    const documentFragment = new DOMParser().parseFromString(markup, "image/svg+xml");
    const svg = documentFragment.querySelector("svg");
    if (!svg) throw new Error(`${diagram.file} is not a valid SVG`);

    const svgTitle = collectText(svg.querySelector("title") || document.createElement("title"));
    const svgDescription = collectText(svg.querySelector("desc") || document.createElement("desc"));

    diagramTitle.textContent = svgTitle || `${diagram.algorithm} ${diagram.application}`;
    diagramDescription.textContent = svgDescription;
    cleanDiagram(svg);
    diagramCanvas.replaceChildren(svg);

    state.steps = buildSteps(svg);
    renderNarration();
    setActiveStep(0);
    narrationList.scrollTo({ top: 0 });
    attachNarrationScroll();
  } catch (error) {
    diagramTitle.textContent = `${diagram.algorithm} ${diagram.application}`;
    diagramDescription.textContent = "";
    showError(`${error.message}. Serve this folder through a local web server so the app can fetch SVG files.`);
  }
}

algorithmSelect.addEventListener("change", () => {
  populateApplications();
  loadDiagram();
});

applicationSelect.addEventListener("change", loadDiagram);

populateAlgorithms();
populateApplications();
loadDiagram();
