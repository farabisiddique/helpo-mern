import TagMultiSelect from './TagMultiSelect';

export default function SkillMultiSelect(props) {
  return (
    <TagMultiSelect
      basePath="/skills"
      listKey="skills"
      itemKey="skill"
      placeholder='Type to search, or add "Other"…'
      emptyHint='Pick from the list, or type a new skill and submit for admin approval — pending items appear yellow.'
      {...props}
    />
  );
}
