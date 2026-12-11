
let currentFiles = [];

// Analyze GitHub repository
async function analyzeRepo() {
  const url = document.getElementById("repoUrl").value.trim();
  const btn = document.getElementById("analyzeBtn");
  const loading = document.getElementById("loading");
  const error = document.getElementById("error");
  const results = document.getElementById("results");

  error.classList.add("hidden");
  results.classList.add("hidden");

  if (!/^https?:\/\/github\.com\/[^/]+\/[^/?#]+/.test(url)) {
    error.textContent = "Please enter a valid public GitHub repository URL.";
    error.classList.remove("hidden");
    return;
  }

  btn.disabled = true;
  btn.textContent = "Analyzing...";
  loading.classList.remove("hidden");

  try {
    const response = await fetch("/api/analyze", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ url })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Analysis failed");
    }

    const repo = data.repository;
    currentFiles = data.files || [];

    document.getElementById("repoName").textContent = repo.name;
    document.getElementById("stars").textContent =
      Number(repo.stargazers_count).toLocaleString();
    document.getElementById("language").textContent =
      repo.language || "Unknown";
    document.getElementById("forks").textContent =
      Number(repo.forks_count).toLocaleString();

    document.getElementById("githubLink").href = repo.html_url;

    document.getElementById("overview").textContent =
      repo.description || "AI project analysis is ready.";

    document.getElementById("analysis").textContent = data.analysis;

    // AI Insights
    document.getElementById("insightsContent").innerHTML =
      '<div class="panel-title">✦ PROJECT ANALYSIS</div>';

    const insightText = document.createElement("p");
    insightText.textContent = data.analysis;
    document.getElementById("insightsContent").appendChild(insightText);

    // File Explorer
    renderFiles(currentFiles);

    // Learning Roadmap
    const roadmapHTML = `
      <div class="roadmap-item">01 — Read the README and understand the project goal.</div>
      <div class="roadmap-item">02 — Explore the main folders and important files.</div>
      <div class="roadmap-item">03 — Understand the technologies used in the project.</div>
      <div class="roadmap-item">04 — Run the project locally and study its workflow.</div>
    `;

    document.getElementById("roadmap").innerHTML =
      '<div class="panel-title">✦ YOUR LEARNING ROADMAP</div>' + roadmapHTML;

    document.getElementById("resultRoadmap").innerHTML = roadmapHTML;

    results.classList.remove("hidden");
    results.scrollIntoView({ behavior: "smooth" });

  } catch (err) {
    error.textContent = "⚠ " + err.message;
    error.classList.remove("hidden");
  } finally {
    loading.classList.add("hidden");
    btn.disabled = false;
    btn.textContent = "✦ Analyze Repository";
  }
}

// Display repository files
function renderFiles(files) {
  const list = document.getElementById("fileList");
  const resultList = document.getElementById("resultFileList");

  list.innerHTML = "";
  resultList.innerHTML = "";

  if (!files.length) {
    list.textContent = "No files found.";
    resultList.textContent = "No files found.";
    return;
  }

  files.forEach(file => {
    [list, resultList].forEach(container => {
      const item = document.createElement("div");
      item.className = "file-item";
      item.textContent = file;
      container.appendChild(item);
    });
  });
}

// Search files in File Explorer
function filterFiles() {
  const query = document.getElementById("fileSearch").value.toLowerCase();

  const filtered = currentFiles.filter(file =>
    file.toLowerCase().includes(query)
  );

  const list = document.getElementById("fileList");
  list.innerHTML = "";

  filtered.forEach(file => {
    const item = document.createElement("div");
    item.className = "file-item";
    item.textContent = file;
    list.appendChild(item);
  });

  if (!filtered.length) {
    list.textContent = "No matching files.";
  }
}

// Search files in results
function filterFilesFromResults() {
  const query = document.getElementById("resultFileSearch").value.toLowerCase();

  const filtered = currentFiles.filter(file =>
    file.toLowerCase().includes(query)
  );

  const list = document.getElementById("resultFileList");
  list.innerHTML = "";

  filtered.forEach(file => {
    const item = document.createElement("div");
    item.className = "file-item";
    item.textContent = file;
    list.appendChild(item);
  });

  if (!filtered.length) {
    list.textContent = "No matching files.";
  }
}

// Repository Scanner button
function startScanner() {
  const scannerUrl = document.getElementById("scannerUrl").value.trim();

  document.getElementById("repoUrl").value = scannerUrl;
  analyzeRepo();
}

// Make functions available to HTML
window.analyzeRepo = analyzeRepo;
window.renderFiles = renderFiles;
window.filterFiles = filterFiles;
window.filterFilesFromResults = filterFilesFromResults;
window.startScanner = startScanner;

// Press Enter to analyze
document.addEventListener("DOMContentLoaded", () => {
  const input = document.getElementById("repoUrl");

  if (input) {
    input.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        analyzeRepo();
      }
    });
  }
});
