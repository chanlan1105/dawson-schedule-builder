<script lang="ts">
    interface Props {
        name: string;
        outlined?: boolean;
        size?: "small" | "normal" | "large" | "xlarge";
        bold?: boolean;
        class?: string;
    }

    let { name, outlined = false, size = "normal", bold = false, class: className = "" }: Props = $props();
</script>

<span
    class={[
        "material-icon",
        className,
        {
            outlined,
            small: size === "small",
            large: size === "large",
            xlarge: size === "xlarge",
            bold
        }
    ]}
    aria-hidden="true">{name}</span
>
