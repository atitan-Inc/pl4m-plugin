# A deliberately broken skill (tools/check-skills.mjs must reject it)

Every line below is wrong on purpose, except where it says "correct".

- Publish with `publish_artefact(content=…)`, a tool that does not exist.
- Make it public with `share(artifact_id, public=true)`, an argument `share` does not take.
- Move it with `move_artifact(artifact_id, folder=…)`, a planned tool with no marker.
- Check `list_folders` first, also planned and unmarked.
- File it with `publish_artifact(content=…, folder="Clients")`, a planned argument with no marker.
- Correct: rename with `update_artifact(title=…)` (when available).
- Correct: `list_artifacts(tag=["client"])` and `list_artifacts(folder=…)` (when available).
- A link to [a missing file](missing.md) and to [a missing heading](SKILL.md#no-such-heading).
- Correct: [this heading](#a-deliberately-broken-skill-toolscheck-skillsmjs-must-reject-it).
