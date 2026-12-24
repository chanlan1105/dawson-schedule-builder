import { tick } from "svelte";
import html2canvas from "html2canvas";

/* --- PNG Export --------------------------------------------------------------------- */

/**
 * Captures the main schedule container as a crisp 2x PNG and triggers a browser download.
 * Temporarily applies export layout classes and cleans them up in a `finally` block so the
 * UI always returns to its interactive state even if rendering fails.
 *
 * @param mainEl - The `<main>` element containing the schedule grid and course lists.
 * @param excludeIntensives - Whether to hide the intensive courses list during capture.
 * @throws {Error} If canvas generation or download setup fails.
 */
export async function exportScheduleAsPng(mainEl: HTMLElement, excludeIntensives: boolean): Promise<void> {
    const intensivesEl = excludeIntensives ? document.getElementById("schedule-intensives-list") : null;
    const previousDisplay = intensivesEl?.style.display ?? "";

    mainEl.classList.add("export");
    if (intensivesEl) {
        intensivesEl.style.display = "none";
    }

    try {
        await tick();
        const canvas = await html2canvas(mainEl, { scale: 2 });
        const dataUrl = canvas.toDataURL("image/png");

        const link = document.createElement("a");
        link.href = dataUrl;
        link.download = "schedule.png";
        link.click();
    } finally {
        mainEl.classList.remove("export");
        if (intensivesEl) {
            intensivesEl.style.display = previousDisplay;
        }
    }
}

/* --- Print -------------------------------------------------------------------------- */

/**
 * Triggers the browser print dialog using the `@media print` stylesheet rules.
 */
export function printSchedule(): void {
    window.print();
}
