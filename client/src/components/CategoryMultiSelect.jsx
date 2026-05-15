import TagMultiSelect from './TagMultiSelect';

export default function CategoryMultiSelect(props) {
  return (
    <TagMultiSelect
      basePath="/categories"
      listKey="categories"
      itemKey="category"
      placeholder='Type to search, or add "Other"…'
      emptyHint='Pick from the list, or type a new one and submit for admin approval — pending items appear yellow.'
      {...props}
    />
  );
}
