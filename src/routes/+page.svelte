<script lang="ts">
    import Navbar from "$lib/components/layout/Navbar.svelte";
    import type { PageData } from "./$types";

    interface Props {
        data: PageData;
    }

    let { data }: Props = $props();
    let courseCount = $derived(Object.keys(data.courseList).length);
</script>

<svelte:head>
    <title>Dawson Mock Schedule Builder</title>
    <meta
        name="description"
        content="Mock schedule builder for Dawson College. Enter your courses, search through the available sections, and build a mock schedule in preparation for registration."
    />
    <meta name="google-site-verification" content="VR47yePspd3cDyeyr8fFzuc_mMp-SmsSdlg-L4JnLec" />
</svelte:head>

<Navbar activeSemester={data.activeSemester} showHomeExtras={true} />

<main class="container-fluid px-5 py-3">
    <div class="alert alert-info mb-0">
        Loaded <strong>{courseCount}</strong> courses for <strong>{data.activeSemester}</strong>.
        Schedule builder workspace will be wired in Phase 3.
    </div>
</main>
