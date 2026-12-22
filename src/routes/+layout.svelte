<script lang="ts">
    import "bootstrap/dist/css/bootstrap.min.css";
    import "../styles/app.scss";
    import type { Snippet } from "svelte";

    interface Props {
        children: Snippet;
    }

    let { children }: Props = $props();
</script>

{@render children()}
