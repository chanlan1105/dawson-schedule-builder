<script lang="ts">
    import { onMount, tick } from "svelte";
    import { PUBLIC_RECAPTCHA_SITE_KEY } from "$env/static/public";
    import Navbar from "$lib/components/layout/Navbar.svelte";

    /* --- Types ---------------------------------------------------------------------- */

    interface GreCaptchaApi {
        render: (
            container: HTMLElement,
            parameters: {
                sitekey: string;
                callback?: () => void;
                "expired-callback"?: () => void;
            }
        ) => number;
        getResponse: (widgetId?: number) => string;
        reset: (widgetId?: number) => void;
        ready: (callback: () => void) => void;
    }

    type WindowWithRecaptcha = Window & {
        grecaptcha?: GreCaptchaApi;
    };

    /* --- Constants ------------------------------------------------------------------ */

    const MAX_FEEDBACK_LENGTH = 1250;

    /* --- State ---------------------------------------------------------------------- */

    let name = $state("");
    let email = $state("");
    let type = $state("");
    let feedback = $state("");

    let isSubmitting = $state(false);
    let submitted = $state(false);
    let showMissingCaptcha = $state(false);
    let errorMessage = $state<string | null>(null);
    let shakeActive = $state(false);

    let captchaContainerEl = $state<HTMLDivElement | null>(null);
    let captchaWidgetId = $state<number | null>(null);
    let shakeTimer: ReturnType<typeof setTimeout> | null = null;

    let charsRemaining = $derived(Math.max(0, MAX_FEEDBACK_LENGTH - feedback.length));

    /* --- reCAPTCHA Lifecycle -------------------------------------------------------- */

    /**
     * Renders the reCAPTCHA v2 checkbox widget once Google's script API is ready.
     * Supports both direct page loads and client-side SvelteKit navigations.
     */
    function mountRecaptchaWidget(): void {
        if (!captchaContainerEl || captchaWidgetId !== null || submitted) {
            return;
        }

        const grecaptcha = (window as WindowWithRecaptcha).grecaptcha;
        if (!grecaptcha?.ready) {
            return;
        }

        grecaptcha.ready(() => {
            if (!captchaContainerEl || captchaWidgetId !== null || submitted) {
                return;
            }
            // Avoid double-rendering if Google's script auto-rendered an existing widget.
            if (captchaContainerEl.childElementCount > 0) {
                return;
            }
            captchaWidgetId = grecaptcha.render(captchaContainerEl, {
                sitekey: PUBLIC_RECAPTCHA_SITE_KEY,
                callback: () => {
                    showMissingCaptcha = false;
                }
            });
        });
    }

    /**
     * Reads the current reCAPTCHA response token from the rendered widget or hidden input.
     *
     * @returns Token string, or empty string if unchecked.
     */
    function getRecaptchaToken(): string {
        const grecaptcha = (window as WindowWithRecaptcha).grecaptcha;
        if (grecaptcha && captchaWidgetId !== null) {
            return grecaptcha.getResponse(captchaWidgetId);
        }

        const hiddenInput = captchaContainerEl?.querySelector<HTMLTextAreaElement>(
            'textarea[name="g-recaptcha-response"]'
        );
        return hiddenInput?.value ?? "";
    }

    /**
     * Resets the reCAPTCHA widget so the user can retry verification.
     */
    function resetRecaptcha(): void {
        const grecaptcha = (window as WindowWithRecaptcha).grecaptcha;
        if (!grecaptcha) {
            return;
        }

        try {
            if (captchaWidgetId !== null) {
                grecaptcha.reset(captchaWidgetId);
            } else {
                grecaptcha.reset();
            }
        } catch {
            // Ignore reset failures if the widget has not finished initializing.
        }
    }

    onMount(() => {
        if (window.location.search.includes("received")) {
            window.history.replaceState({}, document.title, window.location.pathname);
            submitted = true;
            return;
        }

        const existingScript = document.querySelector<HTMLScriptElement>(
            'script[src^="https://www.google.com/recaptcha/api.js"]'
        );

        if ((window as WindowWithRecaptcha).grecaptcha?.ready) {
            mountRecaptchaWidget();
        } else if (existingScript) {
            existingScript.addEventListener("load", mountRecaptchaWidget, { once: true });
        } else {
            const script = document.createElement("script");
            script.src = "https://www.google.com/recaptcha/api.js?render=explicit";
            script.async = true;
            script.defer = true;
            script.addEventListener("load", mountRecaptchaWidget, { once: true });
            document.head.appendChild(script);
        }

        return () => {
            if (shakeTimer) {
                clearTimeout(shakeTimer);
            }
        };
    });

    /* --- Form Handlers -------------------------------------------------------------- */

    /**
     * Re-triggers the `headShake` animation when the user tries to type past the character limit.
     *
     * @param event - Textarea keydown event.
     */
    async function handleFeedbackKeydown(event: KeyboardEvent): Promise<void> {
        const isPrintable =
            event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
        const textarea = event.currentTarget as HTMLTextAreaElement;
        const hasSelection = textarea.selectionStart !== textarea.selectionEnd;

        if (charsRemaining === 0 && isPrintable && !hasSelection) {
            event.preventDefault();
            shakeActive = false;
            await tick();
            if (shakeTimer) {
                clearTimeout(shakeTimer);
            }
            shakeTimer = setTimeout(() => {
                shakeActive = true;
            }, 20);
        }
    }

    /**
     * Validates the reCAPTCHA box, posts form data to `/feedback/submit`, and updates status alerts.
     *
     * @param event - Form submit event.
     */
    async function handleSubmit(event: SubmitEvent): Promise<void> {
        event.preventDefault();
        errorMessage = null;

        const token = getRecaptchaToken();
        if (!token) {
            showMissingCaptcha = true;
            return;
        }

        showMissingCaptcha = false;
        isSubmitting = true;

        try {
            const formData = new FormData();
            formData.set("name", name);
            formData.set("email", email);
            formData.set("type", type);
            formData.set("feedback", feedback);
            formData.set("g-recaptcha-response", token);

            const response = await fetch("/feedback/submit", {
                method: "POST",
                body: formData
            });

            const resultText = (await response.text()).trim();

            if (response.ok && resultText === "ok") {
                submitted = true;
            } else if (resultText === "captcha") {
                resetRecaptcha();
                showMissingCaptcha = false;
                errorMessage = "There was an error validating the reCAPTCHA. Please try again.";
            } else {
                resetRecaptcha();
                errorMessage =
                    "There was an error sending your feedback. Please double-check your entries and try again.";
            }
        } catch (error) {
            console.error("Feedback submission failed:", error);
            resetRecaptcha();
            errorMessage =
                "Unable to reach the server right now. Please check your connection and try again.";
        } finally {
            isSubmitting = false;
        }
    }
</script>

<svelte:head>
    <title>Dawson Mock Schedule Builder - Send Feedback</title>
    <meta name="robots" content="noindex" />
</svelte:head>

<Navbar />

<main class="container-fluid px-5 py-3">
    <div class="row">
        <div class="col-md-3 mb-3">
            <h2>Send Feedback</h2>
            <p>
                I strive to make my schedule builder suit the needs of Dawson students as best I
                can. Please fill out the form to reach out. I appreciate any feedback you can
                provide!
            </p>
        </div>

        <div class="col-md-9">
            {#if !submitted}
                <form id="feedback-form" onsubmit={handleSubmit}>
                    <h4>Personal Details</h4>
                    <p>
                        Optional. You can provide these details in case I need to reach out to
                        follow up on your request.
                    </p>

                    <div class="form-group">
                        <label class="form-label" for="name">Your name:</label>
                        <input
                            type="text"
                            class="form-control"
                            id="name"
                            name="name"
                            autocomplete="name"
                            maxlength="50"
                            bind:value={name}
                        />
                    </div>

                    <div class="form-group">
                        <label class="form-label" for="email">Email address:</label>
                        <input
                            type="email"
                            class="form-control"
                            id="email"
                            name="email"
                            autocomplete="email"
                            maxlength="250"
                            bind:value={email}
                        />
                    </div>

                    <hr />

                    <h4>Feedback</h4>

                    <div class="form-group">
                        <label class="form-label" for="type">Feedback type:</label>
                        <select
                            class="form-select"
                            id="type"
                            name="type"
                            required
                            bind:value={type}
                        >
                            <option value="" disabled></option>
                            <option value="bug">Bug Report</option>
                            <option value="feature">Feature Request</option>
                            <option value="comment">Other Comment</option>
                        </select>
                    </div>

                    <div class="form-group">
                        <label class="form-label" for="feedback">Feedback detail:</label>
                        <textarea
                            id="feedback"
                            name="feedback"
                            class="form-control"
                            maxlength={MAX_FEEDBACK_LENGTH}
                            required
                            bind:value={feedback}
                            onkeydown={handleFeedbackKeydown}
                        ></textarea>
                        <small
                            class={["d-block", { headShake: shakeActive }]}
                            onanimationend={() => (shakeActive = false)}
                        >
                            <span>{charsRemaining}</span> characters remaining
                        </small>
                    </div>

                    <div bind:this={captchaContainerEl}></div>

                    {#if showMissingCaptcha}
                        <div id="invalid-captcha" class="text-danger fw-bold mt-1" role="alert">
                            Please tick the reCAPTCHA box.
                        </div>
                    {/if}

                    <button type="submit" class="btn btn-primary mt-2" disabled={isSubmitting}>
                        {#if isSubmitting}
                            <span
                                class="spinner-border spinner-border-sm me-1"
                                role="status"
                                aria-hidden="true"
                            ></span>
                            Sending&hellip;
                        {:else}
                            Submit
                        {/if}
                    </button>
                </form>
            {/if}

            <div id="alert-container">
                {#if submitted}
                    <div id="feedback-received" class="alert alert-success" role="status">
                        Thanks! Your feedback has been sent.
                    </div>
                {/if}

                {#if errorMessage}
                    <div id="captcha-error" class="alert alert-danger" role="alert">
                        {errorMessage}
                    </div>
                {/if}
            </div>
        </div>
    </div>
</main>

<style lang="scss">
    #feedback {
        min-height: 8rem;
    }

    #alert-container {
        margin-top: 0.5rem;
    }

    @keyframes headShake {
        0% {
            transform: translateX(0);
        }

        6.5% {
            transform: translateX(-6px) rotateY(-9deg);
        }

        18.5% {
            transform: translateX(5px) rotateY(7deg);
        }

        31.5% {
            transform: translateX(-3px) rotateY(-5deg);
        }

        43.5% {
            transform: translateX(2px) rotateY(3deg);
        }

        50% {
            transform: translateX(0);
        }
    }

    .headShake {
        animation: 1s ease-in-out headShake;

        @media (prefers-reduced-motion: reduce) {
            animation: none;
        }
    }
</style>
