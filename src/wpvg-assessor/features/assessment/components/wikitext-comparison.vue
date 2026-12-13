<!--
@file src/wpvg-assessor/features/assessment/components/wikitext-comparison.vue
Purpose: src / features / assessment / components / wikitext comparison module.

Table of contents:
1. Template
-->

<template>
    <div
        class="kanade-wpvg-assessor-comparison"
        role="region"
        tabindex="0"
        :aria-label="label"
    >
        <p
            v-if="!comparison.changed"
            class="kanade-wpvg-assessor-comparison__message"
        >
            {{ noChangesLabel }}
        </p>
        <ul
            v-else-if="compact"
            class="kanade-wpvg-assessor-comparison__compact"
        >
            <li
                v-for="(line, index) in compactLines"
                :key="index"
                :data-kanade-wpvg-assessor-diff-line="line.kind"
            >
                <span v-if="line.kind === 'omitted'">⋯</span>
                <template v-else>
                    <span aria-hidden="true">{{
                        line.kind === 'removed'
                            ? '−'
                            : line.kind === 'added'
                              ? '+'
                              : ' '
                    }}</span>
                    <code>
                        <span
                            v-if="line.kind !== 'context'"
                            class="kanade-wpvg-assessor-sr"
                        >
                            {{
                                line.kind === 'removed'
                                    ? beforeLabel
                                    : afterLabel
                            }}
                        </span>
                        <template
                            v-for="(segment, segmentIndex) in line.segments"
                            :key="segmentIndex"
                        >
                            <del
                                v-if="
                                    segment.kind === 'changed' &&
                                    line.kind === 'removed'
                                "
                                >{{ segment.text }}</del
                            >
                            <ins v-else-if="segment.kind === 'changed'">{{
                                segment.text
                            }}</ins>
                            <span v-else>{{ segment.text }}</span>
                        </template>
                    </code>
                </template>
            </li>
        </ul>
        <table v-else class="diff kanade-wpvg-assessor-comparison__table">
            <caption class="kanade-wpvg-assessor-comparison__caption">
                {{
                    label
                }}
            </caption>
            <colgroup>
                <col class="diff-marker" />
                <col class="diff-content" />
                <col class="diff-marker" />
                <col class="diff-content" />
            </colgroup>
            <thead>
                <tr>
                    <th colspan="2" scope="colgroup" class="diff-otitle">
                        {{ beforeLabel }}
                    </th>
                    <th colspan="2" scope="colgroup" class="diff-ntitle">
                        {{ afterLabel }}
                    </th>
                </tr>
            </thead>
            <tbody>
                <template
                    v-for="(row, rowIndex) in comparison.rows"
                    :key="rowIndex"
                >
                    <tr v-if="row.kind === 'omitted'">
                        <td
                            colspan="2"
                            class="diff-context kanade-wpvg-assessor-comparison__omitted"
                        >
                            ⋯
                        </td>
                        <td
                            colspan="2"
                            class="diff-context kanade-wpvg-assessor-comparison__omitted"
                        >
                            ⋯
                        </td>
                    </tr>
                    <tr v-else>
                        <td
                            class="diff-marker"
                            :data-kanade-wpvg-assessor-marker="
                                row.before.kind === 'removed' ? '−' : ''
                            "
                        ></td>
                        <td
                            class="diff-side-deleted"
                            :class="{
                                'diff-context': row.before.kind === 'context',
                                'diff-deletedline':
                                    row.before.kind === 'removed',
                                'diff-empty': row.before.kind === 'empty',
                            }"
                        >
                            <div>
                                <template
                                    v-for="(segment, segmentIndex) in row
                                        .before.segments"
                                    :key="segmentIndex"
                                >
                                    <del
                                        v-if="segment.kind === 'changed'"
                                        class="diffchange diffchange-inline"
                                        >{{ segment.text }}</del
                                    >
                                    <span v-else>{{ segment.text }}</span>
                                </template>
                            </div>
                        </td>
                        <td
                            class="diff-marker"
                            :data-kanade-wpvg-assessor-marker="
                                row.after.kind === 'added' ? '+' : ''
                            "
                        ></td>
                        <td
                            class="diff-side-added"
                            :class="{
                                'diff-addedline': row.after.kind === 'added',
                                'diff-context': row.after.kind === 'context',
                                'diff-empty': row.after.kind === 'empty',
                            }"
                        >
                            <div>
                                <template
                                    v-for="(segment, segmentIndex) in row.after
                                        .segments"
                                    :key="segmentIndex"
                                >
                                    <ins
                                        v-if="segment.kind === 'changed'"
                                        class="diffchange diffchange-inline"
                                        >{{ segment.text }}</ins
                                    >
                                    <span v-else>{{ segment.text }}</span>
                                </template>
                            </div>
                        </td>
                    </tr>
                </template>
            </tbody>
        </table>
    </div>
</template>
