/**
 * ============================================================================
 * 3D WebGL Robot Model Renderer Module
 * ============================================================================
 * Handles loading, normal generation, texture mapping, and real-time interactive
 * WebGL rendering of the RoboPapiu 3D robot model.
 * 
 * Pipeline Overview:
 * 1. Checks for the `<canvas id="canvas">` element and shader source scripts
 *    (`#vertex` and `#fragment`). Exits gracefully if absent.
 * 2. Asynchronously fetches 5 binary mesh files (`.boj` format) for distinct robot
 *    materials (aluminum, yellow, black, white, blue).
 * 3. Binary Mesh Decoding: Unpacks 16-bit vertex coordinates and face index sets.
 * 4. Model Centering: Calculates bounding box extents and centers the model at (0, 0, 0).
 * 5. Normal Vector Generation & Smoothing:
 *    - Computes triangle surface normals via vector cross products.
 *    - Smooths vertex normals by clustering adjacent faces with high dot-product alignment.
 * 6. Vertex Buffer Generation: Flattens positions, normals, and material coordinates.
 * 7. WebGL Setup: Compiles shaders and binds attributes through the Pleasantry WebGL library.
 * 8. Animation & Interaction Loop: Supports continuous rotation, drag-to-rotate inertia,
 *    and responsive canvas scaling for Retina and mobile displays.
 */
export default class RunRender {
    /**
     * Initializes the RunRender instance and sets up rendering parameters.
     */
    constructor() {
        // --- 1. DOM Elements ---
        this.canvas = document.getElementById("canvas");
        this.vertexShaderEl = document.getElementById("vertex");
        this.fragmentShaderEl = document.getElementById("fragment");

        // --- 2. Guard Clause ---
        // If the canvas element is not present on the current page, exit without error.
        if (!this.canvas) {
            return;
        }

        // --- 3. 3D Model Geometry State ---
        // Array of 3D vertex positions: [[x, y, z], ...]
        this.verts = [];

        // Array of face vertex indices: [[v0, v1, v2], ...]
        this.facein = [];

        // Array of actual face vertex coordinates: [[[x,y,z], [x,y,z], [x,y,z]], ...]
        this.faces = [];

        // Flat array of vertex normals for WebGL buffer
        this.norms = [];

        // Material index associated with each vertex
        this.mats = [];

        // Adjacency mapping: maps vertex index -> array of face indices sharing that vertex
        this.usedBy = [];

        // Smoothed normal vectors for each triangle corner
        this.cornerNorm = [];

        // Geometric surface normals for each triangle face
        this.triNorm = [];

        // Flattened vertices array passed to the WebGL position attribute
        this.vertices = [];

        // Material properties / lighting parameters array
        this.texs = [];

        // Material UV / texture coordinates array
        this.matFinal = [];

        // --- 4. Asynchronous Loading State ---
        // Number of binary mesh downloads currently in-flight
        this.waitingCount = 0;

        // Texture image asset and loaded flag
        this.texLoaded = false;
        this.texture = new Image();

        // WebGL context and texture handle
        this.gl = null;
        this.gtex = null;

        // --- 5. Interaction & Motion Physics State ---
        this.t = 0;
        this.mouseX = 0;
        this.mouseY = 0;
        this.isMouseDown = false;

        // Euler rotation angles (degrees scaled by 100)
        this.dx = 85;
        this.dy = -35;

        // Angular velocities for mouse/touch release inertia
        this.vx = 0;
        this.vy = 0;

        // Automatic idle spin flag (pauses when user interacts)
        this.isRotating = true;

        // Camera zoom multiplier
        this.zoomAmt = 0.7;

        // Current rotation matrix
        this.rotationMatrix = null;

        // Retina detection
        this.isRetina = window.devicePixelRatio > 1;

        // --- 6. Initialize Canvas, Events, and Mesh Loading ---
        this.init();
    }

    /**
     * Sets up canvas dimensions, binds mouse/touch interaction events,
     * loads the diffuse texture, and triggers mesh file downloads.
     */
    init() {
        this.setupCanvasDimensions();
        this.bindEvents();
        this.loadTexture();
        this.loadMeshes();
    }

    /**
     * Determines whether the current user agent is a mobile device.
     * 
     * @returns {boolean} True if client is on a mobile device.
     */
    isMobile() {
        if (typeof window.mobilecheck === "function") {
            return window.mobilecheck();
        }
        const ua = navigator.userAgent || navigator.vendor || window.opera || "";
        return /(android|bb\d+|meego).+mobile|avantgo|bada\/|blackberry|blazer|compal|elaine|fennec|hiptop|iemobile|ip(hone|od)|iris|kindle|lge |maemo|midp|mmp|mobile.+firefox|netfront|opera m(ob|in)i|palm( os)?|phone|p(ixi|re)\/|plucker|pocket|psp|series(4|6)0|symbian|treo|up\.(browser|link)|vodafone|wap|windows (ce|phone)|xda|xiino/i.test(ua);
    }

    /**
     * Configures the canvas buffer dimensions and CSS presentation size
     * based on screen pixel density and mobile device detection.
     */
    setupCanvasDimensions() {
        const isMob = this.isMobile();

        if (this.isRetina && !isMob) {
            // High-DPI desktop: 1200x1200 buffer displayed at 600x600 CSS pixels
            this.canvas.width = 1200;
            this.canvas.height = 1200;
            this.canvas.style.width = "600px";
            this.canvas.style.height = "600px";
        } else if (isMob) {
            // Mobile: 300x300 buffer for lightweight GPU rendering
            this.canvas.width = 300;
            this.canvas.height = 300;
            this.canvas.style.width = "600px";
            this.canvas.style.height = "600px";
        } else {
            // Standard desktop: 600x600 buffer
            this.canvas.width = 600;
            this.canvas.height = 600;
            this.canvas.style.width = "600px";
            this.canvas.style.height = "600px";
        }
    }

    /**
     * Attaches mouse and touch interaction listeners to allow the user
     * to drag and rotate the 3D robot model with realistic momentum.
     */
    bindEvents() {
        // Track mouse movement across the document
        document.addEventListener("mousemove", (e) => this.handlePointerMove(e.clientX, e.clientY));

        // Touch movement handler
        document.addEventListener("touchmove", (e) => {
            if (e && e.touches && e.touches[0]) {
                this.handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
            }
            if (this.isMouseDown) {
                e.preventDefault();
            }
        }, { passive: false });

        // Canvas mouse down
        this.canvas.addEventListener("mousedown", () => this.handlePointerDown());

        // Global mouse up
        document.addEventListener("mouseup", () => this.handlePointerUp());

        // Canvas touch start
        this.canvas.addEventListener("touchstart", (e) => {
            if (e && e.touches && e.touches[0]) {
                this.handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
            }
            this.handlePointerDown();
            e.preventDefault();
        }, { passive: false });

        // Canvas touch end / cancel
        const onTouchEnd = (e) => {
            if (this.isMouseDown) {
                e.preventDefault();
            }
            this.handlePointerUp();
        };
        this.canvas.addEventListener("touchend", onTouchEnd, { passive: false });
        this.canvas.addEventListener("touchcancel", onTouchEnd, { passive: false });
    }

    /**
     * Updates rotation angles and angular velocities when pointer moves.
     * 
     * @param {number} clientX - Current pointer X coordinate in viewport pixels.
     * @param {number} clientY - Current pointer Y coordinate in viewport pixels.
     */
    handlePointerMove(clientX, clientY) {
        const nextMouseX = 300 - clientX;
        const nextMouseY = 300 - clientY;

        if (this.isMouseDown) {
            const rx = this.mouseX - nextMouseX;
            const ry = this.mouseY - nextMouseY;

            // Apply exponential moving average to angular velocity for smooth momentum
            this.vx = 0.7 * this.vx + 0.3 * rx;
            this.vy = 0.7 * this.vy + 0.3 * ry;

            // Update rotation angles directly by drag offset
            this.dx -= rx;
            this.dy -= ry;
        }

        this.mouseX = nextMouseX;
        this.mouseY = nextMouseY;
    }

    /**
     * Pointer pressed down: begins manual rotation and stops automatic idle spin.
     */
    handlePointerDown() {
        this.isMouseDown = true;
        this.isRotating = false;
    }

    /**
     * Pointer released: stops dragging, allowing momentum to coast down.
     */
    handlePointerUp() {
        this.isMouseDown = false;
    }

    /**
     * Loads the master diffuse swatch texture (`/render/combination.png`).
     */
    loadTexture() {
        this.texture.src = "/render/combination.png";
        this.texture.onload = () => {
            this.texLoaded = true;
        };
    }

    /**
     * Kicks off asynchronous downloads for all five robot mesh layers.
     */
    loadMeshes() {
        this.retrieveMesh("/render/aluminum.boj", 0);
        this.retrieveMesh("/render/yellow.boj", 1);
        this.retrieveMesh("/render/black.boj", 2);
        this.retrieveMesh("/render/white.boj", 3);
        this.retrieveMesh("/render/blue.boj", 4);
    }

    /**
     * Decodes a 2-byte unsigned 16-bit integer from binary string data.
     * 
     * @param {string} str - A 2-character binary string slice.
     * @returns {number} The decoded integer.
     */
    decodeInt16(str) {
        return (str.charCodeAt(0) & 0xff) + (str.charCodeAt(1) & 0xff) * 256;
    }

    /**
     * Fetches a binary mesh file via XMLHttpRequest.
     * 
     * @param {string} url - Path to the .boj mesh file.
     * @param {number} materialId - Material ID number to associate with this mesh.
     */
    retrieveMesh(url, materialId) {
        this.waitingCount++;
        const xhr = new XMLHttpRequest();
        xhr.open("GET", url, true);
        xhr.overrideMimeType("text/plain; charset=x-user-defined");

        xhr.onreadystatechange = () => {
            if (xhr.readyState === 4) {
                this.waitingCount--;
                if (xhr.status === 200 || xhr.status === 0) {
                    this.parseBinaryMesh(xhr.responseText, materialId);
                }

                // Once all mesh files have finished downloading, center model and build buffers
                if (this.waitingCount === 0) {
                    this.centerModel();
                    this.generate();
                }
            }
        };

        xhr.send();
    }

    /**
     * Parses the custom .boj binary mesh format:
     * - Skips 256 bytes of header metadata.
     * - Reads vertex count (2 bytes).
     * - Iterates over 6-byte vertex chunks (x, y, z as 16-bit integers scaled to 3D space).
     * - Iterates over remaining 6-byte face index chunks (triangles).
     * 
     * @param {string} rawData - Binary response string from the server.
     * @param {number} materialId - The material index for these vertices.
     */
    parseBinaryMesh(rawData, materialId) {
        // Skip first 256 bytes of header
        let s = rawData.substring(256);
        const vertexShift = this.verts.length;

        // Read total vertex count (first 2 bytes)
        const vertexCountSlice = s.substring(0, 2);
        const vertexCount = this.decodeInt16(vertexCountSlice);
        s = s.substring(2);

        // Process 6-byte records
        for (let i = 0; i < s.length; i += 6) {
            if (i / 6 < vertexCount) {
                // Vertex position record (2 bytes per axis)
                const xyz = s.substr(i, 6);
                let x = this.decodeInt16(xyz.substr(0, 2)) / 256 / 256;
                let y = this.decodeInt16(xyz.substr(2, 2)) / 256 / 256;
                let z = this.decodeInt16(xyz.substr(4, 2)) / 256 / 256;

                // Scale and offset into world space coordinates
                x = x * 1100 - 0;
                y = y * 1400 - 100;
                z = z * 800 - 400;

                this.verts.push([x, y, z]);
                this.mats.push(materialId);
            } else {
                // Triangle face index record (2 bytes per vertex index)
                const xyz = s.substr(i, 6);
                const x = this.decodeInt16(xyz.substr(0, 2));
                const y = this.decodeInt16(xyz.substr(2, 2));
                const z = this.decodeInt16(xyz.substr(4, 2));

                // 1-based index converted to 0-based with cumulative vertexShift
                const face = [x - 1 + vertexShift, y - 1 + vertexShift, z - 1 + vertexShift];
                this.facein.push(face);
                this.faces.push([this.verts[face[0]], this.verts[face[1]], this.verts[face[2]]]);
            }
        }
    }

    /**
     * Centers the entire composite 3D model around the coordinate origin (0, 0, 0)
     * by computing its axis-aligned bounding box (AABB) and subtracting the center point.
     */
    centerModel() {
        if (this.verts.length === 0) {
            return;
        }

        const mins = [this.verts[0][0], this.verts[0][1], this.verts[0][2]];
        const maxs = [this.verts[0][0], this.verts[0][1], this.verts[0][2]];

        // Find bounding box min and max
        for (let i = 0; i < this.verts.length; i++) {
            for (let j = 0; j < 3; j++) {
                mins[j] = Math.min(mins[j], this.verts[i][j]);
                maxs[j] = Math.max(maxs[j], this.verts[i][j]);
            }
        }

        // Subtract midpoint from all vertex positions to center the model
        for (let i = 0; i < this.verts.length; i++) {
            for (let j = 0; j < 3; j++) {
                this.verts[i][j] -= (mins[j] + maxs[j]) / 2;
            }
        }
    }

    /**
     * Generates surface normals and smooth vertex normals for lighting calculations:
     * 1. Calculates geometric face normals for every triangle using vector cross product.
     * 2. For each vertex corner, averages neighboring triangle normals that share
     *    the same vertex and face approximately the same direction (dot product > 0.9).
     */
    generateNormals() {
        const matrixLib = window.matrix;
        if (!matrixLib) {
            return;
        }

        // Initialize adjacency table for each vertex
        for (let i = 0; i < this.verts.length; i++) {
            this.usedBy[i] = [];
        }

        // Register each triangle face into its constituent vertices' adjacency lists
        for (let i = 0; i < this.faces.length; i++) {
            this.usedBy[this.facein[i][0]].push(i);
            this.usedBy[this.facein[i][1]].push(i);
            this.usedBy[this.facein[i][2]].push(i);
            this.triNorm[i] = matrixLib.triangleNormal(this.faces[i][0], this.faces[i][1], this.faces[i][2]);
        }

        // Calculate smoothed corner normals
        for (let i = 0; i < this.faces.length; i++) {
            this.cornerNorm[i] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];

            for (let j = 0; j < 3; j++) {
                const involvedTriangles = this.usedBy[this.facein[i][j]];
                let count = 0;
                const myNorm = this.triNorm[i];
                const resNorm = [0, 0, 0];

                for (let k = 0; k < involvedTriangles.length; k++) {
                    const thatTriangle = involvedTriangles[k];
                    const thatNormal = this.triNorm[thatTriangle];
                    const dotted = matrixLib.dot(thatNormal, myNorm);

                    // If adjacent face normal is nearly parallel (within ~25 degrees), include it in smoothing
                    if (dotted > 0.9) {
                        count++;
                        resNorm[0] += thatNormal[0];
                        resNorm[1] += thatNormal[1];
                        resNorm[2] += thatNormal[2];
                    } else if (dotted < -0.9) {
                        count++;
                        resNorm[0] -= thatNormal[0];
                        resNorm[1] -= thatNormal[1];
                        resNorm[2] -= thatNormal[2];
                    }
                }

                if (count > 0) {
                    resNorm[0] /= count;
                    resNorm[1] /= count;
                    resNorm[2] /= count;
                }
                this.cornerNorm[i][j] = resNorm;
            }
        }
    }

    /**
     * Looks up material lighting properties based on material identifier:
     * [shininess, ambient, diffuse, specular]
     * 
     * @param {number} materialId - Material category number (0-4).
     * @returns {number[]} Array of 4 material property coefficients.
     */
    valFor(materialId) {
        switch (materialId) {
            case 0:
                // Metal: sharp specular highlight, moderate diffuse
                return [10, 0.1, 9, 0.07];
            case 1:
                // Yellow paint: high shininess, strong diffuse
                return [100, 0, 20, 0];
            case 2:
            case 3:
            case 4:
            default:
                // Black, White, Blue: standard matte / plastic
                return [40, 0.1, 9, 0.1];
        }
    }

    /**
     * Assembles flattened WebGL attribute arrays from geometry and material data.
     */
    generate() {
        this.generateNormals();

        const flatVertices = [];
        this.vertices = flatVertices;

        // Flatten triangle vertices, corner normals, and material IDs
        for (let i = 0; i < this.faces.length; i++) {
            flatVertices.push(this.faces[i][0]);
            flatVertices.push(this.faces[i][1]);
            flatVertices.push(this.faces[i][2]);

            this.matFinal.push(this.mats[this.facein[i][0]]);
            this.matFinal.push(this.mats[this.facein[i][1]]);
            this.matFinal.push(this.mats[this.facein[i][2]]);

            this.norms.push(this.cornerNorm[i][0]);
            this.norms.push(this.cornerNorm[i][1]);
            this.norms.push(this.cornerNorm[i][2]);
        }

        // Map material IDs into lighting coefficients and texture UV coordinate offsets
        for (let i = 0; i < this.matFinal.length; i++) {
            this.texs[i] = this.valFor(this.matFinal[i]);

            switch (this.matFinal[i]) {
                case 0:
                    this.matFinal[i] = [0, 0, 0];
                    break;
                case 1:
                    this.matFinal[i] = [1 / 3, 0, 0];
                    break;
                case 2:
                    this.matFinal[i] = [0, 1 / 3, 0];
                    break;
                case 3:
                    this.matFinal[i] = [1 / 3, 1 / 3, 0];
                    break;
                case 4:
                    this.matFinal[i] = [2 / 3, 0, 0];
                    break;
            }
        }

        // Initialize WebGL pipeline once geometry is ready
        this.begin();
    }

    /**
     * Initializes the WebGL context via Pleasantry library, compiles shaders,
     * uploads attribute buffers, creates textures, and starts the render loop.
     */
    begin() {
        // Wait until texture has loaded before initializing WebGL
        if (!this.texLoaded) {
            setTimeout(() => this.begin(), 10);
            return;
        }

        if (typeof window.pleasantry !== "function") {
            return;
        }

        const gl = window.pleasantry(this.canvas);
        this.gl = gl;

        // Compile vertex and fragment shader sources from script tags
        if (this.vertexShaderEl) {
            gl.vertexSource(this.vertexShaderEl.innerHTML);
        }
        if (this.fragmentShaderEl) {
            gl.fragmentSource(this.fragmentShaderEl.innerHTML);
        }

        // Define and bind WebGL static attributes
        gl.attributes(["pos", "norm", "matPos", "textureProp"]);
        gl.staticAttribute("pos", this.vertices);
        gl.staticAttribute("norm", this.norms);
        gl.staticAttribute("matPos", this.matFinal);
        gl.staticAttribute("textureProp", this.texs);

        // Upload diffuse texture to GPU
        this.gtex = gl.createTexture(this.texture, 0, "material");

        // Start real-time render loop
        this.renderLoop();
    }

    /**
     * Main animation and rendering loop driven by requestAnimationFrame:
     * - Applies inertia decay to angular rotation velocities.
     * - Auto-spins model when idle (`isRotating == true`).
     * - Computes 3D transformation matrices using Euler Y and X rotations.
     * - Uploads uniforms to the shader and draws triangles.
     */
    renderLoop() {
        const matrixLib = window.matrix;
        if (!matrixLib || !this.gl) {
            return;
        }

        // 1. Coasting / Inertia physics: Apply angular velocity if user is not actively dragging
        if (!this.isMouseDown) {
            this.dx -= this.vx;
            this.dy -= this.vy;
        }

        // Velocity damping factor (10% friction per frame)
        this.vx *= 0.9;
        this.vy *= 0.9;

        // Wrap horizontal rotation angle cleanly within [0, 2*PI*100)
        this.dx = (this.dx + Math.PI * 2 * 100) % (Math.PI * 2 * 100);

        // Auto-rotation around vertical axis when not dragging
        if (this.isRotating) {
            this.dx += 0.25;
        }

        // Clamp vertical pitch angle between -160 and 50 degrees to prevent camera flipping
        this.dy = Math.min(50, Math.max(-160, this.dy));
        this.t += 0.01;

        // 2. Build 4x4 rotation matrix
        let r = matrixLib.identity(4);
        r = matrixLib.mul(r, matrixLib.rotateY(this.dx / 100));
        r = matrixLib.mul(r, matrixLib.rotateX(this.dy / 100));
        this.rotationMatrix = r;

        // 3. Upload shader uniform parameters
        this.gl.uniformFloat("zoom", this.zoomAmt);
        this.gl.uniformMat4("rots", r);
        this.gl.uniformMat4("rotsi", matrixLib.invert4(r));
        this.gl.uniformFloat("fog", 0);

        // 4. Render 3D triangle mesh
        this.gl.triangleList("pos");

        // 5. Request next animation frame
        requestAnimationFrame(() => this.renderLoop(), this.canvas);
    }
}
