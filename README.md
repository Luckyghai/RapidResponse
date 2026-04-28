# 🚨 RapidResponse

**RapidResponse** is a real-time emergency coordination web application designed specifically for the hospitality industry. Built for a hackathon, this platform streamlines crisis management by connecting guests, staff, managers, and first responders through a unified, high-performance, and cyberpunk-inspired interface.

## 🌟 Key Features

* **Multi-Role System:** Dedicated, tailored interfaces for Guests, Staff, Managers, and Responders.
* **Real-Time Data Synchronization:** Powered by Firebase, ensuring all parties have the most up-to-date information during an emergency.
* **AI-Guided Crisis Management:** Integrates Gemini AI to provide automated, actionable guidance for guests and generate instant incident briefings for first responders.
* **Premium "Mission Control" UI:** A stunning, fully responsive glassmorphism/cyberpunk aesthetic built with vanilla HTML, CSS, and JavaScript.
* **Demo Mode:** Includes a robust `localStorage` fallback for seamless, error-free hackathon presentations.

## 🛠️ Technology Stack

* **Frontend:** HTML5, CSS3 (Vanilla, Glassmorphism design), JavaScript (ES6+)
* **Backend / Database:** Firebase
* **AI Integration:** Google Gemini AI
* **Design:** Stitch MCP for UI generation

## 🚀 Getting Started

To run the application locally:

1. Clone the repository:
   ```bash
   git clone https://github.com/Luckyghai/RapidResponse.git
   ```
2. Navigate to the project directory:
   ```bash
   cd RapidResponse
   ```
3. Open `index.html` in your web browser, or serve the directory using a local development server (recommended):
   ```bash
   # Using Node.js (http-server)
   npx http-server
   ```
   *or*
   ```bash
   # Using Python 3
   python3 -m http.server
   ```
4. Configure Firebase (if not using Demo Mode) by updating your specific credentials in `js/firebase-config.js`.

## 📂 Project Structure

* `index.html` - Landing page / entry point
* `guest.html`, `staff.html`, `manager.html`, `responder.html` - Role-specific dashboards
* `css/styles.css` - Global styling and cyberpunk UI rules
* `js/` - Logic for Firebase connections and role-specific functionalities
* `.stitch/` - UI design assets

## 🎯 Hackathon Objective

This project was developed with a focus on speed, reliability, and clear communication during critical moments. By leveraging AI and real-time syncing, RapidResponse aims to drastically reduce response times and optimize crisis coordination in hospitality settings.
