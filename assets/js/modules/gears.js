/**
 * ============================================================================
 * Animated Canvas Gears Module
 * ============================================================================
 * Renders two intermeshing mechanical cogs/gears in HTML5 `<canvas>` elements
 * situated in the website header (`#gears1` and `#gears2`).
 * 
 * Features:
 * - High-DPI / Retina display support (scales canvas resolution 2x on HiDPI displays).
 * - Smooth trigonometric procedural gear generation with configurable tooth counts,
 *   inner and outer radii, and phase offsets.
 * - Non-linear gear rotation kinematics: uses a sine-modulated time curve that creates
 *   an authentic mechanical intermittent dwell/rotation effect.
 * - Custom composite operations:
 *     - 'destination-out' punches a circular axle hole in the center of the gear.
 *     - 'source-atop' stamps an organic noise texture onto the gear face.
 * - Mobile optimization: on smaller screens (`#ismobile`), the gears render once
 *   as a static image rather than continuously animating to preserve battery and CPU.
 */
export default class Gears {
    /**
     * Initializes the Gears class and starts canvas setup.
     */
    constructor() {
        // --- 1. Canvas DOM Elements ---
        this.canvas1 = document.getElementById("gears1");
        this.canvas2 = document.getElementById("gears2");

        // --- 2. Guard Clause ---
        // Exit if canvases are missing or if 2D canvas context is not supported
        if (
            !this.canvas1 ||
            !this.canvas2 ||
            !this.canvas1.getContext ||
            !this.canvas2.getContext
        ) {
            return;
        }

        // --- 3. 2D Rendering Contexts ---
        this.ctx1 = this.canvas1.getContext("2d");
        this.ctx2 = this.canvas2.getContext("2d");

        // --- 4. Configuration & State ---
        // Flag to prevent continuous animation loop on mobile devices
        this.drawnOnce = false;

        // Detect if the user's screen is Retina / High-DPI
        this.retina = window.devicePixelRatio > 1;

        // If true, strokes the gear with thick round joins for smoother, beveled tooth edges
        this.roundy = true;

        // Animation timer reference
        this.animationTimer = null;

        // Noise overlay texture image
        this.noiseImg = new Image();
        this.noiseImg.onload = () => {
            this.noiseImg.ready = true;
        };
        this.noiseImg.src = "assets/img/noisy.png";

        // --- 5. Initialize dimensions and schedule animation ---
        this.init();
    }

    /**
     * Configures canvas dimensions and offsets, then starts the animation loop.
     */
    init() {
        // If not a high-DPI display, resize canvases to standard 1x CSS resolution
        // (The HTML markup defaults to 424x424 and 544x544 for 2x retina display)
        if (!this.retina) {
            this.canvas1.width = 212;
            this.canvas1.height = 212;
            this.canvas2.width = 272;
            this.canvas2.height = 272;
        }

        // Apply absolute position offsets in the header container
        this.canvas1.style.left = "43px";
        this.canvas1.style.top = "43px";
        this.canvas2.style.left = "212px";
        this.canvas2.style.top = "-82px";

        // Delay starting the animation loop by 1500ms so initial page slide-in transitions finish smoothly
        setTimeout(() => {
            this.startAnimation();
        }, 1500);
    }

    /**
     * Checks if the page is currently in mobile viewport mode by reading computed visibility of #ismobile.
     * 
     * @returns {boolean} True if mobile mode is active.
     */
    isMobile() {
        if (window.getComputedStyle) {
            const el = document.getElementById("ismobile");
            if (el) {
                const vis = window.getComputedStyle(el).visibility;
                return vis.toLowerCase().indexOf("v") >= 0;
            }
        }
        return false;
    }

    /**
     * Main animation frame: clears both canvases and renders the left and right gears.
     */
    drawGears() {
        // On mobile, render once statically and skip subsequent frames to save battery
        if (this.isMobile() && this.drawnOnce) {
            return;
        }
        this.drawnOnce = true;

        // Clear canvas areas based on whether retina scaling is active
        if (this.retina) {
            this.ctx1.clearRect(0, 0, 424, 424);
            this.ctx2.clearRect(0, 0, 544, 544);
        } else {
            this.ctx1.clearRect(0, 0, 212, 212);
            this.ctx2.clearRect(0, 0, 272, 272);
        }

        // Set the dark gray fill color
        this.ctx1.fillStyle = "#353535";
        this.ctx2.fillStyle = "#353535";

        // Left gear:
        // Outer radius 100, inner radius 70, tooth shape factor 0, speed multiplier -0.5 (counter-clockwise),
        // angular offset 0.515 radians (to interlock teeth with right gear)
        this.drawGear(100, 70, 0, -0.5, 0.515, this.ctx1);

        // Right gear:
        // Outer radius 130, inner radius 100, tooth shape factor 0, speed multiplier 0.5 (clockwise),
        // angular offset 0
        this.drawGear(130, 100, 0, 0.5, 0, this.ctx2);
    }

    /**
     * Draws a single parametric cog/gear onto the specified 2D canvas context.
     * 
     * @param {number} r1 - Outer tooth tip radius.
     * @param {number} r2 - Inner tooth valley radius.
     * @param {number} w - Tooth taper weighting factor.
     * @param {number} m - Rotational speed and direction multiplier.
     * @param {number} off - Angular phase offset in radians for tooth mesh alignment.
     * @param {CanvasRenderingContext2D} c - Target canvas rendering context.
     */
    drawGear(r1, r2, w, m, off, c) {
        c.beginPath();

        // 1. Calculate time-based rotation angle with non-linear harmonic modulation
        let g = (Date.now() / 100.0) * (m || 1);
        g = g % (Math.PI * 16 * 6);
        g = g + Math.sin(g); // Modulate with sine to create a mechanical pause/pulse effect
        g = g / 6;

        c.save();

        // 2. High-DPI scaling: scale canvas coordinates by 2x if on retina display
        if (this.retina) {
            c.scale(2, 2);
        }

        // Center origin at gear axis (r1 + 6 margin) and rotate canvas
        c.translate(r1 + 6, r1 + 6);
        c.rotate(g);
        c.moveTo(0, 0);

        // 3. Generate 32 tooth points around the circumference (8 teeth, 4 vertices per tooth)
        for (let i = 0; i <= 4 * 8; i++) {
            let r = r1; // Tip radius
            let t = (Math.PI * 2 * i) / 32 + (off || 0);

            // Alternate between outer radius (tip) and inner radius (valley)
            if (i % 4 === 1 || i % 4 === 2) {
                r = r2;
            }

            // Interpolate tooth profile taper
            const base = i - (i % 4) + 2;
            const baset = (Math.PI * 2 * base) / 32;
            t = t * (1 - w) + w * baset;

            // Plot vertex on circle perimeter using polar-to-Cartesian conversion
            c.lineTo(Math.cos(t) * r, Math.sin(t) * r);
        }

        // Fill gear body
        c.fill();

        // 4. Optionally stroke with thick line to create rounded tooth tips
        if (this.roundy) {
            c.strokeStyle = c.fillStyle;
            c.lineWidth = 10;
            c.lineJoin = "round";
            c.stroke();
        }

        // 5. Punch out center axle hole using destination-out composite mode
        c.globalCompositeOperation = "destination-out";
        c.beginPath();
        c.moveTo(0, 0);
        c.arc(0, 0, 0.5 * r2, 0, Math.PI * 2);
        c.fill();

        // 6. Apply noise texture overlay using source-atop composite mode
        c.globalCompositeOperation = "source-atop";
        if (this.noiseImg.ready) {
            c.drawImage(this.noiseImg, 0, 0);
            c.drawImage(this.noiseImg, -300, 0);
            c.drawImage(this.noiseImg, -300, -300);
            c.drawImage(this.noiseImg, 0, -300);
        }

        c.restore();
    }

    /**
     * Starts the periodic rendering interval (~28.5 FPS at 35ms interval).
     * 
     * @param {number} intervalMs - Frame interval in milliseconds.
     */
    startAnimation(intervalMs = 35) {
        if (this.animationTimer) {
            clearInterval(this.animationTimer);
        }
        this.animationTimer = setInterval(() => this.drawGears(), intervalMs);
    }

    /**
     * Stops the animation interval if running.
     */
    stopAnimation() {
        if (this.animationTimer) {
            clearInterval(this.animationTimer);
            this.animationTimer = null;
        }
    }
}
