/**
 * @file scripts/build-assets.ts
 * Purpose: Prepare embedded assets without changing meaningful whitespace.
 * Contents: Readable JavaScript literals and Vue-aware markup compaction.
 */

import { babelParse, MagicString } from '@vue/compiler-sfc';
import type { SFCTemplateBlock } from '@vue/compiler-sfc';

type TemplateChildren = NonNullable<SFCTemplateBlock['ast']>['children'];
type TemplateNode = TemplateChildren[number];

const htmlWhitespace = /^[\t\n\f\r ]*$/u;
const startTagTail = /^([\t\n\f\r ]*)\/?>/u;
const lineBreak = /[\r\n]/u;

/** Encode a string as a multiline JavaScript literal without evaluating it. */
export function createReadableAssetLiteral(source: string): string {
    return (
        '`' +
        source
            .replaceAll('\\', '\\\\')
            .replaceAll('`', '\\`')
            .replaceAll('${', '\\${')
            .replaceAll('\r', '\\r') +
        '`'
    );
}

/** Remove template indentation while retaining Vue's parsed text and expressions. */
export function compactVueTemplate(template: SFCTemplateBlock): string {
    const { content, ast, loc } = template;
    const offset = loc.start.offset;
    const result = new MagicString(content);

    function replaceGap(start: number, end: number, value = ''): boolean {
        const from = start - offset;
        const to = end - offset;
        if (!htmlWhitespace.test(content.slice(from, to))) return false;
        if (from < to) result.overwrite(from, to, value);
        return true;
    }

    function compactChildren(
        children: TemplateChildren,
        start: number,
        end: number,
    ): void {
        for (const child of children) {
            replaceGap(start, child.loc.start.offset);
            if ('tag' in child) compactElement(child);
            if (child.type === 5 && child.content.type === 4) {
                const expression = child.content;
                replaceGap(
                    child.loc.start.offset + 2,
                    expression.loc.start.offset,
                );
                replaceGap(
                    expression.loc.end.offset,
                    child.loc.end.offset - 2,
                    expression.loc.source.endsWith('}') ? ' ' : '',
                );
                compactExpression(expression);
            }
            if (child.type === 2) {
                const raw = child.loc.source;
                const condensed = raw.replace(/[\t\n\f\r ]+/gu, ' ');
                // Match Vue's text output and leave entity spellings intact.
                if (condensed !== raw && condensed === child.content) {
                    result.overwrite(
                        child.loc.start.offset - offset,
                        child.loc.end.offset - offset,
                        condensed,
                    );
                }
            }
            start = child.loc.end.offset;
        }
        replaceGap(start, end);
    }

    function compactElement(
        element: Extract<TemplateNode, { tag: string }>,
    ): void {
        if (/^(?:pre|textarea|script|style)$/iu.test(element.tag)) return;
        const start = element.loc.start.offset;
        const source = element.loc.source;
        let afterAttribute = start + 1 + element.tag.length;
        for (const { loc: attribute } of element.props) {
            // Vue consumes v-pre during parsing. Keep its untracked source.
            if (!replaceGap(afterAttribute, attribute.start.offset, ' '))
                return;
            afterAttribute = attribute.end.offset;
        }
        const tail = startTagTail.exec(source.slice(afterAttribute - start));
        if (!tail) return;
        const selfClosing = tail[0].endsWith('/>');
        // Keep a separator between an unquoted attribute value and the slash.
        replaceGap(
            afterAttribute,
            afterAttribute + tail[1].length,
            selfClosing && element.props.length ? ' ' : '',
        );
        for (const prop of element.props) {
            if (prop.type === 7 && prop.exp?.type === 4)
                compactExpression(prop.exp);
        }

        const openingEnd = afterAttribute + tail[0].length;
        const closingStart = start + source.lastIndexOf('</');
        if (closingStart >= openingEnd) {
            compactChildren(element.children, openingEnd, closingStart);
            replaceGap(
                closingStart + 2 + element.tag.length,
                element.loc.end.offset - 1,
            );
        }
    }

    // Keep one line break between tokens for ASI and line comments.
    function compactExpression(expression: {
        content: string;
        loc: TemplateNode['loc'];
    }): void {
        const { content: code, loc } = expression;
        if (code !== loc.source || !lineBreak.test(code)) return;
        const wrapped = `(${code})`;
        let tokens;
        try {
            tokens = babelParse(wrapped, { tokens: true }).tokens;
        } catch {
            // Vue also accepts directive statements and v-for bindings.
            return;
        }
        if (!tokens) return;
        const start = loc.start.offset - 1;
        for (let index = 1; index < tokens.length - 1; index += 1) {
            const previous = tokens[index - 1];
            const next = tokens[index];
            if (lineBreak.test(wrapped.slice(previous.end, next.start))) {
                replaceGap(start + previous.end, start + next.start, '\n');
            }
        }
    }

    if (ast) compactChildren(ast.children, offset, loc.end.offset);
    return result.toString().trim();
}
