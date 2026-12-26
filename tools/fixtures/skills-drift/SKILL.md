# A deliberately broken skill (tools/check-skills.mjs must reject it)

Every line below is wrong on purpose, except where it says "correct".

- Publish with `publish_artefact(content=…)`, a tool that does not exist.
- Make it public with `share(artifact_id, public=true)`, an argument `share` does not take.
- Rename with `get_artifact(artifact_id, title=…)`, which only reads and refuses `title`.
- Archive it with `example_planned_tool(artifact_id)`, a planned tool with no marker.
- Check `example_listed_tool` first, also planned and unmarked.
- Publish with `publish_artifact(content=…, example_arg=…)`, a planned argument with no marker.
- Publish a file with `publish_artifact(file_path=…)`, an argument only the local server takes, on an unmarked line.
- Correct: `example_planned_tool(artifact_id)` (when available).
- Correct: on a local stdio server, `publish_artifact(file_path=…)`.
- Correct: rename with `update_artifact(artifact_id, title=…)`.
- Correct: `list_artifacts(tag=["client"])`, `list_artifacts(folder_id="root")` and `move_artifact(artifact_id, folder_id=…)`.
- A link to [a missing file](missing.md) and to [a missing heading](SKILL.md#no-such-heading).
- Correct: [this heading](#a-deliberately-broken-skill-toolscheck-skillsmjs-must-reject-it).
- Publish with `pl4m publish dist --description "x"`, a flag the CLI does not have.
- Ship with `pl4m deploy dist`, a command the CLI does not have.
- Correct: `pl4m check dist --path /docs/`.
