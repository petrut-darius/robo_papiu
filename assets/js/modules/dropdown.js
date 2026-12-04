/**
 * ============================================================================
 * Dropdown Navigation Module
 * ============================================================================
 * Manages the multi-column mega-dropdown navigation menu for the RoboPapiu theme.
 * 
 * Features:
 * - Automatically finds all navigation tabs inside the navigation bar.
 * - Extracts submenu lists (`<ul>`) from the clicked tab and mounts them into a
 *   dedicated drop-down drawer (`#below`).
 * - Distributes submenus into alternating left and right columns.
 * - Dynamically calculates the drawer height based on a position marker (`#belowpos`)
 *   for smooth expand/collapse transitions.
 * - Removes `<noscript>` fallback links so JavaScript interaction takes over smoothly.
 */
export default class Dropdown {
    /**
     * Initializes the Dropdown class instance and caches required DOM elements.
     */
    constructor() {
        // --- 1. Gather all required DOM elements ---
        // Container element holding all top-level tab buttons
        this.navContainer = document.getElementById("dropdownnavtabs");

        // The outer expandable container whose height is animated
        this.belowBox = document.getElementById("belowbox");

        // Sentinel element placed at the bottom of the drawer to calculate full expanded height
        this.belowPos = document.getElementById("belowpos");

        // The inner container where the active tab's submenus (<ul> elements) are injected
        this.below = document.getElementById("below");

        // --- 2. Guard clause ---
        // If essential dropdown elements are not present on the current page, exit gracefully.
        if (!this.navContainer || !this.belowBox || !this.below) {
            return;
        }

        // --- 3. Instance state ---
        // Reference to the currently active/opened navigation tab element
        this.activeTab = null;

        // Boolean flag indicating whether the dropdown drawer is currently open
        this.isOpen = false;

        // Array storing all valid top-level navigation tab elements
        this.tabs = [];

        // --- 4. Initialize event listeners and tab configuration ---
        this.init();
    }

    /**
     * Discovers all navigation tabs within the container and initializes their behavior.
     */
    init() {
        // Convert HTMLCollection of child elements into a standard JavaScript array
        const children = Array.from(this.navContainer.children);

        // Filter out any elements that do not carry the "navtab" class
        this.tabs = children.filter((child) => child.classList.contains("navtab"));

        // Configure each navigation tab individually
        this.tabs.forEach((tab) => this.setupTab(tab));
    }

    /**
     * Highlights an active tab with the theme's signature yellow color and noise texture.
     * 
     * @param {HTMLElement} tab - The tab element to highlight.
     */
    highlight(tab) {
        tab.style.backgroundColor = "#FFD802";
        tab.style.backgroundImage = 'url("assets/img/noisy.png")';
        tab.style.color = "#111111";
        tab.style.textShadow = "none";
    }

    /**
     * Removes the active highlight styles from a tab, restoring its default appearance.
     * 
     * @param {HTMLElement} tab - The tab element to un-highlight.
     */
    unhighlight(tab) {
        tab.style.backgroundColor = "";
        tab.style.backgroundImage = "";
        tab.style.color = "";
        tab.style.textShadow = "";
    }

    /**
     * Utility method to transfer all child DOM nodes from one parent element to another.
     * Used to restore submenus back to their original tab when another tab is selected.
     * 
     * @param {HTMLElement} oldParent - The element currently holding the children.
     * @param {HTMLElement} newParent - The destination element to receive the children.
     */
    moveChildren(oldParent, newParent) {
        while (oldParent.firstChild) {
            newParent.appendChild(oldParent.firstChild);
        }
    }

    /**
     * Prepares a single tab by stripping non-JS fallback elements and attaching click listeners.
     * 
     * @param {HTMLElement} tab - The tab element to configure.
     */
    setupTab(tab) {
        // In the HTML markup, <a> tags are provided for non-JS accessibility.
        // For tabs that contain text (not just an icon/logo), we remove this anchor so clicking
        // the tab triggers the dropdown drawer instead of navigating to a link.
        const anchor = tab.querySelector("a");
        if (anchor && anchor.querySelectorAll("img").length === 0) {
            anchor.remove();
        }

        // Attach click event listener. An arrow function ensures 'this' references this Dropdown instance.
        tab.addEventListener("click", () => this.handleTabClick(tab));
    }

    /**
     * Handles tab click events: toggles drawer open/closed, shifts submenus into the drawer,
     * and adjusts drawer height.
     * 
     * @param {HTMLElement} tab - The tab element that was clicked.
     */
    handleTabClick(tab) {
        // If a tab was previously active, remove its highlight styling
        if (this.activeTab) {
            this.unhighlight(this.activeTab);
        }

        // Case A: User clicked a different tab
        if (this.activeTab !== tab) {
            // Return any submenus from the previously active tab back to their home
            if (this.activeTab) {
                this.moveChildren(this.below, this.activeTab);
            }

            // Update current active tab reference and open the drawer
            this.activeTab = tab;
            this.isOpen = true;

            // Extract all submenu lists (<ul>) from the newly active tab
            const uls = Array.from(tab.querySelectorAll("ul"));

            // Alternate CSS classes "left" and "right" for two-column menu layout,
            // then move the submenu into the drop-down container (#below)
            uls.forEach((ul, index) => {
                ul.className = index % 2 === 0 ? "left" : "right";
                this.below.appendChild(ul);
            });
        } else {
            // Case B: User clicked the currently active tab -> toggle its open/closed state
            this.isOpen = !this.isOpen;
        }

        // Update visual styles and animate drawer height
        if (this.isOpen) {
            this.highlight(tab);
            // Measure the offsetTop of the sentinel marker (#belowpos) to get the natural height of the submenus
            const height = this.belowPos ? Math.max(0, this.belowPos.offsetTop) : 0;
            this.belowBox.style.height = `${height}px`;
        } else {
            // Collapse the drawer smoothly to 0 height
            this.belowBox.style.height = "0";
        }
    }
}
