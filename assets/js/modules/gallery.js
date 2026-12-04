/**
 * ============================================================================
 * Gallery / Carousel Module
 * ============================================================================
 * Manages the featured banner photo slider on the RoboPapiu home page.
 * 
 * Features:
 * - Parses slide metadata (title, tab label, background image URL, link URL,
 *   and description content) from an embedded `<script type="text/data" id="gallerysource">` tag.
 * - Dynamically generates clickable tabs in the right-hand tray (`#gallerytabs`).
 * - Smooth two-layer sliding transition:
 *     - An upper layer (`#galleryimagetop`) slides into view (`translateX(0%)`).
 *     - Upon transition end, the underlying layer (`#galleryimagebottom`) is updated
 *       with the new image, and the upper layer instantly resets off-screen (`translateX(-100%)`).
 * - Auto-rotation with a CSS-animated visual progress bar (`#gallerymoveprogress`).
 * - Graceful queuing if the user clicks a tab while another slide animation is running.
 */
export default class Gallery {
    /**
     * Initializes the Gallery slider instance.
     * 
     * @param {number} autoTransitionTime - Duration in seconds for each slide before auto-advancing.
     */
    constructor(autoTransitionTime = 10) {
        // --- 1. Configuration ---
        this.autoTransitionTime = autoTransitionTime;
        this.sectionDelimiter = "#SECTION#";

        // --- 2. DOM Elements ---
        this.sourceEl = document.getElementById("gallerysource");
        this.tabsContainer = document.getElementById("gallerytabs");
        this.imageTop = document.getElementById("galleryimagetop");
        this.imageBottom = document.getElementById("galleryimagebottom");
        this.linkEl = document.getElementById("gallerylink");
        this.textEl = document.getElementById("gallerytext");
        this.progressBar = document.getElementById("gallerymoveprogress");

        // --- 3. Guard Clause ---
        // If required gallery DOM elements are not present on this page, exit gracefully.
        if (
            !this.sourceEl ||
            !this.tabsContainer ||
            !this.imageTop ||
            !this.imageBottom ||
            !this.linkEl ||
            !this.textEl ||
            !this.progressBar
        ) {
            return;
        }

        // --- 4. Internal State ---
        // Array of all parsed slide objects: { index, title, url, image, content, tab }
        this.slides = [];

        // Reference to the currently active / visible slide
        this.oldSlide = null;

        // Slide that was clicked while an animation was already in progress
        this.queuedSlide = null;

        // Slide that is currently in the middle of animating into view
        this.movingSlide = null;

        // --- 5. Initialize the gallery ---
        this.init();
    }

    /**
     * Initializes the gallery: binds event listeners, parses slides, and displays the first slide.
     */
    init() {
        // Bind transition end handlers for the top image and progress bar animations
        this.imageTop.addEventListener("transitionend", () => this.settle());
        this.progressBar.addEventListener("transitionend", () => this.handleProgressEnd());

        // Parse slide content from the data container
        this.parseSlides();

        // If at least one slide was parsed, launch the gallery with a random starting slide
        if (this.slides.length > 0) {
            this.startRandomSlide();
        }
    }

    /**
     * Parses slide descriptions from the raw text inside #gallerysource.
     * 
     * The expected format in #gallerysource is:
     *   #SECTION#Slide Title | Tab Label
     *   https://image-url
     *   https://link-url
     *   Slide description text spanning multiple lines...
     */
    parseSlides() {
        const rawText = this.sourceEl.innerHTML.trim();
        const lines = rawText.split(/\s*[\n\r]+\s*/g);
        let currentSlide = null;

        for (let i = 0; i < lines.length;) {
            const line = lines[i];

            if (line.indexOf(this.sectionDelimiter) === 0) {
                // Section header found: split into [Slide Title, Tab Label]
                const headerText = line.substring(this.sectionDelimiter.length);
                const titleParts = headerText.split(" | ");

                currentSlide = {
                    index: this.slides.length,
                    title: titleParts[0] || "",
                    image: lines[i + 1] || "",
                    url: lines[i + 2] || "",
                    content: ""
                };

                this.slides.push(currentSlide);

                // Create the tab element in the sidebar tray
                this.createTab(currentSlide, titleParts[1] || currentSlide.title);

                // Advance index past header, image URL, and link URL
                i += 3;
            } else {
                // Text line belonging to the current slide description
                if (currentSlide) {
                    currentSlide.content += line + " ";
                }
                i++;
            }
        }
    }

    /**
     * Creates and attaches a tab button for a slide in the side tray (#gallerytabs).
     * 
     * @param {Object} slide - The slide object.
     * @param {string} tabTitle - The label text to display on the tab button.
     */
    createTab(slide, tabTitle) {
        const tab = document.createElement("div");
        tab.className = "tab";

        const tabAnchor = document.createElement("a");
        tabAnchor.innerHTML = tabTitle;

        // When clicked, manually switch to this slide (disables auto-transition bar)
        tabAnchor.addEventListener("click", () => {
            this.selectSlide(slide, false);
        });

        tab.appendChild(tabAnchor);
        this.tabsContainer.appendChild(tab);

        // Keep a reference to the tab DOM node on the slide object for styling updates
        slide.tab = tab;
    }

    /**
     * Initiates the CSS transform slide-in animation for a new slide.
     * 
     * @param {Object} slide - The slide to transition to.
     */
    switchTo(slide) {
        if (this.movingSlide) {
            throw new Error("A slide is already active; cannot switchTo new slide.");
        }

        this.movingSlide = slide;

        // Load the new image into the top layer and slide it in from left to right (0%)
        this.imageTop.style.backgroundImage = `url('${slide.image}')`;
        this.imageTop.style.transition = "transform 0.4s";
        this.imageTop.style.transform = "translateX(0%)";
    }

    /**
     * Transition end handler: Called when #galleryimagetop completes its slide-in animation.
     * Copies the image to the bottom layer, instantly resets the top layer off-screen,
     * and processes any slide that was queued while this animation was running.
     */
    settle() {
        if (!this.movingSlide) {
            return;
        }

        // Commit the moving slide as the current active slide
        this.oldSlide = this.movingSlide;

        // Reset the top image position off-screen (-100%) without animation
        this.imageTop.style.transform = "translateX(-100%)";
        this.imageTop.style.transition = "";

        // Update the bottom background image to match the newly settled slide
        this.imageBottom.style.backgroundImage = `url('${this.movingSlide.image}')`;

        // Clear the moving slide flag
        this.movingSlide = null;

        // If the user clicked another tab while this animation was playing, process it now
        if (this.queuedSlide) {
            const next = this.queuedSlide;
            this.queuedSlide = null;
            setTimeout(() => this.selectSlide(next, false), 1);
        }
    }

    /**
     * Activates a slide: highlights its tab, updates title/description/link,
     * and controls progress bar animation.
     * 
     * @param {Object} slide - The slide object to display.
     * @param {boolean} auto - Whether this transition was triggered automatically by the timer.
     */
    selectSlide(slide, auto = false) {
        // If manually clicked by user, reset the progress bar immediately
        if (!auto) {
            this.progressBar.style.transition = "";
            this.progressBar.style.transform = "";
        }

        // Update tab active classes in the side tray
        for (let i = 0; i < this.slides.length; i++) {
            this.slides[i].tab.className = "tab";
        }
        slide.tab.className = "tab activetab";

        // Update link URL and description markup
        this.linkEl.href = slide.url;
        this.textEl.innerHTML = `<h2>${slide.title}</h2><br>${slide.content} <em style="color:#2600FF;">Citeste</em>`;

        // If auto-transitioning, animate the progress bar smoothly across the slide duration
        if (auto) {
            this.progressBar.style.transform = "translateX(0)";
            this.progressBar.style.transitionProperty = "transform";
            this.progressBar.style.transitionDuration = `${this.autoTransitionTime}s`;

            // First-run case: if no slide was active yet, display immediately without sliding
            if (!this.oldSlide) {
                this.oldSlide = slide;
                this.switchTo(slide);
                return this.settle();
            }
        }

        // If an animation is currently running, queue this slide
        if (this.movingSlide) {
            this.queuedSlide = slide;
        } else if (slide !== this.oldSlide) {
            // Start sliding in the new image
            this.switchTo(slide);
        }
    }

    /**
     * Handler called when the progress bar finishes its countdown transition.
     * Resets the bar and advances to the next slide in circular order.
     */
    handleProgressEnd() {
        if (!this.oldSlide) {
            return;
        }

        // Reset progress bar back to -100% position
        this.progressBar.style.transitionDuration = "";
        this.progressBar.style.transform = "translateX(-100%)";

        // Determine next slide index (wrapping back to 0 at the end of the list)
        const nextIndex = (this.oldSlide.index + 1) % this.slides.length;
        const nextSlide = this.slides[nextIndex];

        // Advance to next slide automatically
        setTimeout(() => this.selectSlide(nextSlide, true), 1);
    }

    /**
     * Chooses a random slide to start the gallery on initial page load.
     */
    startRandomSlide() {
        const randomIndex = Math.floor(Math.random() * this.slides.length);
        this.selectSlide(this.slides[randomIndex], true);
    }
}
