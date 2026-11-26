
// =====================================
// PLAYTUBE - YOUTUBE DATA API
// =====================================

// Paste your API key between the quotes.
const YOUTUBE_API_KEY = "AIzaSyAgE6-9h832vXjxxGuX1BbqRYojFqGqUYk";

const API = "https://www.googleapis.com/youtube/v3";

let videos = [];
let nextPageToken = "";
let currentQuery = "";
let currentVideo = null;
let currentMode = "search";
let shortsVideos = [];

let liked = JSON.parse(localStorage.getItem("liked") || "[]");
let later = JSON.parse(localStorage.getItem("later") || "[]");
let history = JSON.parse(localStorage.getItem("history") || "[]");
let subscriptions = JSON.parse(localStorage.getItem("subscriptions") || "[]");
let comments = JSON.parse(localStorage.getItem("comments") || "{}");

const content = document.getElementById("content");
const searchInput = document.getElementById("searchInput");

// Save browser data
function saveData() {
  localStorage.setItem("liked", JSON.stringify(liked));
  localStorage.setItem("later", JSON.stringify(later));
  localStorage.setItem("history", JSON.stringify(history));
  localStorage.setItem("subscriptions", JSON.stringify(subscriptions));
  localStorage.setItem("comments", JSON.stringify(comments));
}

function escapeHTML(value) {
  return String(value || "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  })[c]);
}

function showLoading() {
  content.innerHTML = '<div class="loading">Loading videos...</div>';
}

// =====================================
// FETCH YOUTUBE VIDEOS
// =====================================

async function fetchVideos(query, more = false, shortMode = false) {
  if (!YOUTUBE_API_KEY || YOUTUBE_API_KEY.includes("PASTE_")) {
    content.innerHTML = '<p class="error">Please add your YouTube API key in script.js.</p>';
    return;
  }

  if (!more) {
    currentQuery = query;
    nextPageToken = "";
    currentMode = shortMode ? "shorts" : "search";
    showLoading();
  }

  try {
    const params = new URLSearchParams({
      part: "snippet",
      type: "video",
      maxResults: "50",
      q: currentQuery,
      key: YOUTUBE_API_KEY,
      order: "relevance",
      safeSearch: "moderate"
    });

    if (shortMode) {
      params.set("videoDuration", "short");
    }

    if (more && nextPageToken) {
      params.set("pageToken", nextPageToken);
    }

    const response = await fetch(`${API}/search?${params}`);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error?.message || "YouTube search failed");
    }

    nextPageToken = data.nextPageToken || "";

    const ids = data.items
      .map(item => item.id.videoId)
      .filter(Boolean);

    if (!ids.length) {
      if (!more) {
        content.innerHTML = '<p class="empty">No videos found.</p>';
      }
      return;
    }

    // Get actual views, duration and other video details
    const detailsResponse = await fetch(
      `${API}/videos?part=snippet,statistics,contentDetails&id=${ids.join(",")}&key=${encodeURIComponent(YOUTUBE_API_KEY)}`
    );

    const details = await detailsResponse.json();

    if (!detailsResponse.ok) {
      throw new Error(details.error?.message || "Could not load video details");
    }

    let results = details.items || [];

    // Shorts-style feed: filter videos up to 180 seconds.
    // This does not guarantee that every video is an official Short.
    if (shortMode) {
      results = results.filter(v => durationSeconds(v.contentDetails.duration) <= 180);
    }

    results = results.map(v => ({
      id: v.id,
      title: v.snippet.title,
      channel: v.snippet.channelTitle,
      channelId: v.snippet.channelId,
      thumbnail: v.snippet.thumbnails.high?.url ||
                 v.snippet.thumbnails.medium?.url,
      avatar: "",
      views: Number(v.statistics.viewCount || 0).toLocaleString() + " views",
      date: new Date(v.snippet.publishedAt).toLocaleDateString(),
      description: v.snippet.description,
      duration: v.contentDetails.duration
    }));

    if (shortMode) {
      shortsVideos = more ? [...shortsVideos, ...results] : results;
      renderShorts();
    } else {
      videos = more ? [...videos, ...results] : results;
      renderVideos();
    }

  } catch (error) {
    content.innerHTML =
      `<p class="error">${escapeHTML(error.message)}</p>`;
  }
}

// Convert ISO duration into seconds
function durationSeconds(duration) {
  const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);

  if (!match) return 0;

  return Number(match[1] || 0) * 3600 +
         Number(match[2] || 0) * 60 +
         Number(match[3] || 0);
}

// =====================================
// VIDEO CARDS
// =====================================

function renderVideos() {
  document.getElementById("categories").style.display = "flex";

  const cards = videos.map(video => `
    <article class="video-card" data-video="${escapeHTML(video.id)}">
      <img class="thumbnail"
        src="${escapeHTML(video.thumbnail)}"
        alt="${escapeHTML(video.title)}">

      <div class="video-info">
        <div>
          <h3>${escapeHTML(video.title)}</h3>
          <p>${escapeHTML(video.channel)}</p>
          <p>${escapeHTML(video.views)} • ${escapeHTML(video.date)}</p>
        </div>
      </div>
    </article>
  `).join("");

  content.innerHTML = `
    <div class="video-grid">${cards}</div>
    ${nextPageToken ? '<button class="load-more" id="loadMore">Load More Videos</button>' : ""}
  `;

  document.getElementById("loadMore")?.addEventListener("click", () => {
    fetchVideos(currentQuery, true, false);
  });
}

// Open a video inside PlayTube
function openVideo(id) {
  const video = videos.find(v => v.id === id) ||
                shortsVideos.find(v => v.id === id);

  if (!video) return;

  currentVideo = video;

  history = [id, ...history.filter(x => x !== id)];
  saveData();

  document.getElementById("categories").style.display = "none";

  content.innerHTML = `
    <div class="player-page">
      <div>
        <iframe class="player-video"
          src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1"
          title="${escapeHTML(video.title)}"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowfullscreen>
        </iframe>

        <div class="player-details">
          <h2>${escapeHTML(video.title)}</h2>
          <p>${escapeHTML(video.channel)} • ${escapeHTML(video.views)}</p>

          <div class="action-row">
            <button class="action-btn" id="likeBtn">
              👍 ${liked.includes(id) ? "Liked" : "Like"} (${liked.includes(id) ? "1" : "0"})
            </button>
            <button class="action-btn" id="laterBtn">
              ⏰ Watch Later
            </button>
            <button class="action-btn subscribe" id="subscribeBtn">
              ${subscriptions.includes(video.channelId) ? "Subscribed" : "Subscribe"}
            </button>
          </div>

          <p>${escapeHTML(video.description)}</p>

          <div class="comments">
            <h3>Comments</h3>
            <br>
            <input id="commentInput" placeholder="Add a comment...">
            <button id="commentBtn">Comment</button>
            <div id="commentList"></div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById("likeBtn").onclick = () => toggleLike(id);
  document.getElementById("laterBtn").onclick = () => toggleLater(id);
  document.getElementById("subscribeBtn").onclick =
    () => toggleSubscribe(video.channelId);

  document.getElementById("commentBtn").onclick = addComment;

  renderComments();
}

// =====================================
// LIKES AND SUBSCRIPTIONS
// =====================================

function toggleLike(id) {
  liked = liked.includes(id)
    ? liked.filter(x => x !== id)
    : [...liked, id];

  saveData();
  openVideo(id);
}

function toggleLater(id) {
  later = later.includes(id)
    ? later.filter(x => x !== id)
    : [...later, id];

  saveData();
  alert("Watch Later updated!");
}

function toggleSubscribe(channelId) {
  subscriptions = subscriptions.includes(channelId)
    ? subscriptions.filter(x => x !== channelId)
    : [...subscriptions, channelId];

  saveData();

  if (currentVideo) openVideo(currentVideo.id);
}

// =====================================
// COMMENTS - LOCAL DEMO
// =====================================

function addComment() {
  const input = document.getElementById("commentInput");
  const value = input.value.trim();

  if (!value || !currentVideo) return;

  if (!comments[currentVideo.id]) {
    comments[currentVideo.id] = [];
  }

  comments[currentVideo.id].push(value);
  saveData();
  renderComments();
}

function renderComments() {
  const list = document.getElementById("commentList");
  if (!list || !currentVideo) return;

  const data = comments[currentVideo.id] || [];

  list.innerHTML = data.length
    ? data.map(c => `<div class="comment">👤 ${escapeHTML(c)}</div>`).join("")
    : '<p class="empty">No comments yet.</p>';
}

// =====================================
// SEARCH
// =====================================

function searchVideos() {
  const query = searchInput.value.trim();

  if (!query) return;

  fetchVideos(query);
}

document.getElementById("searchBtn").onclick = searchVideos;

searchInput.addEventListener("keydown", event => {
  if (event.key === "Enter") searchVideos();
});

// =====================================
// CATEGORY FILTERS
// =====================================

document.querySelectorAll(".category").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".category").forEach(b =>
      b.classList.remove("active")
    );

    button.classList.add("active");

    searchInput.value = button.dataset.query === "popular videos"
      ? "" : button.dataset.query;

    fetchVideos(button.dataset.query);
  });
});

// =====================================
// SHORTS-STYLE FEED
// =====================================

async function showShorts() {
  document.getElementById("categories").style.display = "none";
  shortsVideos = [];
  fetchVideos("shorts", false, true);
}

function renderShorts() {
  content.innerHTML = `
    <h2 style="margin-bottom:20px">PlayTube Shorts</h2>

    <div class="shorts-grid">
      ${shortsVideos.map(v => `
        <div class="short-card">
          <iframe
            src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.id)}"
            title="${escapeHTML(v.title)}"
            loading="lazy"
            allow="autoplay; encrypted-media; picture-in-picture"
            allowfullscreen>
          </iframe>
          <h3>${escapeHTML(v.title)}</h3>
          <p>${escapeHTML(v.channel)}</p>
          <p>${escapeHTML(v.views)}</p>
          <button class="action-btn" data-short="${escapeHTML(v.id)}">
            ▶ Open video
          </button>
        </div>
      `).join("")}
    </div>

    ${nextPageToken ? '<button class="load-more" id="loadMoreShorts">Load More Shorts</button>' : ""}
  `;

  document.querySelectorAll("[data-short]").forEach(button => {
    button.onclick = () => openVideo(button.dataset.short);
  });

  document.getElementById("loadMoreShorts")?.addEventListener("click", () => {
    fetchVideos(currentQuery, true, true);
  });
}

// =====================================
// HISTORY / LIKED / WATCH LATER
// =====================================

function showSavedVideos(ids, heading) {
  document.getElementById("categories").style.display = "none";

  const saved = ids.map(id =>
    videos.find(v => v.id === id) ||
    shortsVideos.find(v => v.id === id)
  ).filter(Boolean);

  content.innerHTML = `<h2>${heading}</h2>`;

  if (!saved.length) {
    content.innerHTML += '<p class="empty">No videos saved here yet.</p>';
    return;
  }

  const oldVideos = videos;
  videos = saved;
  renderVideos();
  videos = oldVideos;
}

function showHistory() {
  showSavedVideos(history, "Watch History");
}

function showWatchLater() {
  showSavedVideos(later, "Watch Later");
}

function showLiked() {
  showSavedVideos(liked, "Liked Videos");
}

function showSubscriptions() {
  document.getElementById("categories").style.display = "none";
  content.innerHTML = '<h2>Subscriptions</h2><p class="empty">Your subscribed channel IDs are saved in this browser. Shared channel feeds require additional API requests.</p>';
}

// =====================================
// HOME PAGE
// =====================================

function showHome() {
  document.getElementById("categories").style.display = "flex";

  document.querySelectorAll(".category").forEach(b =>
    b.classList.remove("active")
  );

  document.querySelector('.category[data-query="popular videos"]')
    ?.classList.add("active");

  searchInput.value = "";
  fetchVideos("popular videos");
}

// =====================================
// THEME
// =====================================

document.getElementById("themeBtn").onclick = () => {
  document.body.classList.toggle("dark");

  const dark = document.body.classList.contains("dark");

  localStorage.setItem("darkMode", dark);

  document.getElementById("themeBtn").innerHTML = dark
    ? '<i class="fa-solid fa-sun"></i>'
    : '<i class="fa-solid fa-moon"></i>';
};

if (localStorage.getItem("darkMode") === "true") {
  document.body.classList.add("dark");
  document.getElementById("themeBtn").innerHTML =
    '<i class="fa-solid fa-sun"></i>';
}

// =====================================
// SIDEBAR
// =====================================

document.getElementById("menuBtn").onclick = () => {
  document.body.classList.toggle("collapsed");
};

// Click a video card
content.addEventListener("click", event => {
  const card = event.target.closest("[data-video]");

  if (card) {
    openVideo(card.dataset.video);
  }
});

// START PLAYTUBE
showHome();
