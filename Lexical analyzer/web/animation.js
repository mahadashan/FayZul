// What every animation shares. Motion, formerly Framer Motion, runs the ones in
// the page and drives the 3D scenes, which are drawn with three.js.

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const latestAnimation = new WeakMap();

/**
 * Animates an element with Motion, unless the system asks for less motion.
 * Times are in seconds. The element's own styles are restored afterwards,
 * because a leftover transform would change how everything inside it is laid
 * out.
 */
function animate(node, keyframes, options) {
  if (reducedMotion.matches) return Promise.resolve();
  const animation = Motion.animate(node, keyframes, options);
  latestAnimation.set(node, animation);
  return animation.finished.then(
    () =>
      new Promise((resolve) => {
        // Motion writes the last value once more, in the frame after it ends.
        Motion.frame.postRender(() => {
          if (latestAnimation.get(node) === animation) {
            for (const name of Object.keys(keyframes)) node.style[name] = "";
          }
          resolve();
        });
      }),
  );
}

// A page swings up into place, like a sheet on a hinge.
function openSheet(node) {
  animate(
    node,
    {
      opacity: [0, 1],
      transform: [
        "perspective(1400px) translateY(26px) rotateX(-9deg)",
        "perspective(1400px) translateY(0px) rotateX(0deg)",
      ],
    },
    { type: "spring", duration: 0.7, bounce: 0.18, opacity: { duration: 0.3 } },
  );
}

let scenes;

/**
 * Loads the 3D scenes. Resolves with null where the graphics card can't draw
 * them, and the page keeps its flat pictures.
 */
function loadScenes() {
  scenes ??= (async () => {
    const context = document
      .createElement("canvas")
      .getContext("webgl2", { failIfMajorPerformanceCaveat: true });
    if (!context) return null;
    // Without a graphics card the processor draws every frame, which is too slow.
    const info = context.getExtension("WEBGL_debug_renderer_info");
    const card = info ? context.getParameter(info.UNMASKED_RENDERER_WEBGL) : "";
    context.getExtension("WEBGL_lose_context")?.loseContext();
    if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(card)) return null;
    try {
      return await import("/scenes.js");
    } catch {
      return null;
    }
  })();
  return scenes;
}
