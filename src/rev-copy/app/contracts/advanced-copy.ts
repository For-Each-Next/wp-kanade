/**
 * @file src/rev-copy/app/contracts/advanced-copy.ts
 * Purpose: Contracts for the advanced-copy host runtime and source headings.
 * Contents: Rendering, settled updates, and parsed source section choices.
 */

export interface CodexRuntime {
    components: Record<string, unknown>;

    h(
        component: unknown,
        props?: Record<string, unknown> | null,
        children?: unknown,
    ): unknown;

    render(node: unknown, container: Element): void;

    nextTick(): Promise<void>;
}

export interface SourceSection {
    readonly anchor: string;
    readonly label: string;
    readonly level: number;
    readonly number: string;
}
