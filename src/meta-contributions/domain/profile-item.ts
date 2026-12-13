import {
    renderContributionItem,
    type ContributionEntry,
    type ContributionSectionId,
} from './contributions.ts';
import {
    renderProfileRecordItem,
    type ProfileRecord,
    type ProfileRecordSectionId,
} from './profile-records.ts';

export type ProfileItem = { number?: number } & (
    | {
          section: 'contributions';
          group: ContributionSectionId;
          defaultSite: string;
          entry: ContributionEntry;
      }
    | {
          section: ProfileRecordSectionId;
          defaultSite: string;
          entry: ProfileRecord;
      }
);

export function profileItemSource(item: ProfileItem): string {
    return item.section === 'contributions'
        ? renderContributionItem(
              item.group,
              item.defaultSite,
              item.entry,
              item.number,
          )
        : renderProfileRecordItem(
              item.section,
              item.defaultSite,
              item.entry,
              item.number,
          );
}
