import { categorySchema } from '@mostakhlas/shared';
import { resourceRouter, tree } from '../../core/resource.ts';

export const categoriesRoutes = resourceRouter({
  module: 'categories', table: 'admin_categories', schema: categorySchema,
  columns: { name: 'name', nameEn: 'name_en', parentId: 'parent_id' }, search: ['name', 'name_en'],
  ...tree('admin_categories'),
});
