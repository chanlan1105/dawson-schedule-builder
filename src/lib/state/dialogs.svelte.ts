/* --- Types -------------------------------------------------------------------------- */

/**
 * Configuration options for a queued confirm dialog.
 */
export interface ConfirmOptions {
    yesLabel?: string;
    noLabel?: string;
}

/**
 * Configuration options for a queued prompt dialog.
 */
export interface PromptOptions {
    defaultValue?: string;
    placeholder?: string;
    okLabel?: string;
    cancelLabel?: string;
}

interface AlertDialogItem {
    kind: "alert";
    paragraphs: string[];
    resolve: () => void;
}

interface ConfirmDialogItem {
    kind: "confirm";
    paragraphs: string[];
    yesLabel: string;
    noLabel: string;
    resolve: (result: boolean) => void;
}

interface PromptDialogItem {
    kind: "prompt";
    paragraphs: string[];
    defaultValue: string;
    placeholder: string;
    okLabel: string;
    cancelLabel: string;
    resolve: (result: string | null | false) => void;
}

export type DialogQueueItem = AlertDialogItem | ConfirmDialogItem | PromptDialogItem;

/* --- Reactive FIFO Queue State ------------------------------------------------------ */

let queue = $state<DialogQueueItem[]>([]);

/**
 * Currently visible dialog at the head of the FIFO queue, or `null` when idle.
 */
export function getActiveDialog(): DialogQueueItem | null {
    return queue.length > 0 ? queue[0] : null;
}

/**
 * Normalizes a string or array of strings into an array of paragraph lines.
 *
 * @param message - Single paragraph string or list of paragraphs.
 * @returns Non-empty paragraph array.
 */
function normalizeParagraphs(message: string | readonly string[]): string[] {
    return Array.isArray(message) ? [...message] : [message as string];
}

/**
 * Advances the queue by removing the currently displayed dialog.
 */
function dequeueCurrent(): void {
    queue = queue.slice(1);
}

/* --- Public Dialog API -------------------------------------------------------------- */

/**
 * Enqueues a non-native Alert dialog and resolves when the user dismisses it.
 *
 * @param message - Message text or list of paragraphs to display.
 * @returns Promise resolving after the dialog is dismissed.
 */
export function showAlert(message: string | readonly string[]): Promise<void> {
    return new Promise<void>((resolve) => {
        queue = [
            ...queue,
            {
                kind: "alert",
                paragraphs: normalizeParagraphs(message),
                resolve
            }
        ];
    });
}

/**
 * Enqueues a non-native Confirm dialog and resolves to `true` (affirmative) or `false` (negative/Escape).
 *
 * @param message - Message text or list of paragraphs to display.
 * @param options - Optional custom button labels.
 * @returns Promise resolving to the user's boolean choice.
 */
export function showConfirm(message: string | readonly string[], options: ConfirmOptions = {}): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
        queue = [
            ...queue,
            {
                kind: "confirm",
                paragraphs: normalizeParagraphs(message),
                yesLabel: options.yesLabel ?? "Yes",
                noLabel: options.noLabel ?? "No",
                resolve
            }
        ];
    });
}

/**
 * Enqueues a non-native Prompt dialog. Resolves to the raw string when submitted with non-empty
 * trimmed text, `null` when submitted empty/whitespace-only, or `false` when cancelled/escaped.
 *
 * @param message - Prompt message text or list of paragraphs.
 * @param options - Optional default value, placeholder, and button labels.
 * @returns Promise resolving to the entered string, `null`, or `false`.
 */
export function showPrompt(
    message: string | readonly string[],
    options: PromptOptions = {}
): Promise<string | null | false> {
    return new Promise<string | null | false>((resolve) => {
        queue = [
            ...queue,
            {
                kind: "prompt",
                paragraphs: normalizeParagraphs(message),
                defaultValue: options.defaultValue ?? "",
                placeholder: options.placeholder ?? "",
                okLabel: options.okLabel ?? "OK",
                cancelLabel: options.cancelLabel ?? "Cancel",
                resolve
            }
        ];
    });
}

/**
 * Resolves and closes the active dialog at the head of the queue.
 *
 * @param result - Resolution payload matching the active dialog kind.
 */
export function resolveActiveDialog(result?: boolean | string | null): void {
    const active = queue[0];
    if (!active) {
        return;
    }

    dequeueCurrent();

    if (active.kind === "alert") {
        active.resolve();
    } else if (active.kind === "confirm") {
        active.resolve(Boolean(result));
    } else {
        if (result === false || result === true || result === undefined) {
            active.resolve(false);
        } else {
            active.resolve(result);
        }
    }
}
