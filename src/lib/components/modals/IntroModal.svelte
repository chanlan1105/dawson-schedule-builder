<script lang="ts">
    import ModalShell from "$lib/components/modals/ModalShell.svelte";

    interface Props {
        open: boolean;
        onClose: (launchTutorial: boolean) => void;
    }

    let { open, onClose }: Props = $props();
</script>

<ModalShell {open} id="intro-modal" ariaLabelledBy="intro-modal-title" dialogClass="modal-lg">
    <div class="modal-content">
        <div class="modal-header">
            <h3 class="modal-title" id="intro-modal-title">Lucas' Mock Schedule Creator for Dawson</h3>
        </div>

        <div class="modal-body">
            <h4>
                This is <strong>not</strong> an official schedule generator. Official registration must be done
                through the Registration Module on
                <a href="https://dawsoncollege.omnivox.ca" target="_blank" rel="noopener noreferrer">Omnivox</a>
                at your scheduled time.
            </h4>

            <p>
                Note: In the case of data discrepancy between this schedule creator and the
                <a
                    href="https://timetable.dawsoncollege.qc.ca/"
                    target="_blank"
                    rel="noopener noreferrer"
                >Timetable and Registration Guide</a>, the data in the Timetable prevails.
            </p>

            <p>
                Use this program with caution. Always double-check course section details in the
                <a
                    href="https://timetable.dawsoncollege.qc.ca/"
                    target="_blank"
                    rel="noopener noreferrer"
                >Timetable</a>
                and make sure there are still
                <a
                    href="https://myintranet.dawsoncollege.qc.ca/registration/course.seats.php"
                    target="_blank"
                    rel="noopener noreferrer"
                >Course Seats Available</a>
                in your section prior to registering.
            </p>

            <p>
                This program works best on a computer or tablet/iPad, using any modern browser (Chrome, Firefox,
                etc.)
            </p>

            <p>
                When you close this window, a tutorial will walk you through this program. You can launch this
                window or the tutorial again from the overflow menu at the top right corner of your screen.
            </p>

            <p>
                Links not working? You can access the resources through Omnivox, under
                <em>My College Services</em> on the Web.
            </p>
        </div>

        <div class="modal-footer">
            <button type="button" class="btn btn-link" onclick={() => onClose(false)}>
                Skip tutorial
            </button>
            <button type="button" class="btn btn-primary" onclick={() => onClose(true)}>
                Close and launch tutorial
            </button>
        </div>
    </div>
</ModalShell>
