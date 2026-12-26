import { workItemSchema } from '@mostakhlas/shared';
import { resourceRouter, tree } from '../../core/resource.ts';

export const workItemsRoutes = resourceRouter({
  module: 'workItems', table: 'work_items', schema: workItemSchema,
  columns: { name: 'name', nameEn: 'name_en', parentId: 'parent_id' }, search: ['name', 'name_en'],
  ...tree('work_items'),
});
