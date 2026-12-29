// Stock LF content ids from clean installs of @mindfoldhq/trellis
// 0.5.19, 0.6.17 and 0.7.0-beta.4. Adding a host re-records *local*
// .trellis edits in .template-hashes.json, so that file alone cannot
// authorise discarding local workflows, config or replaced scripts.
// Only include paths mini removes or overwrites. Unknowns get a copy.
// prettier-ignore
export const trellisDefaults: Record<string, readonly string[]> = {
  ".trellis/config.yaml": ["5c9207418cecc390e9d86d589b4183b831f76697d92fb42fefd5221cd8772e51", "a966e6d374e9e6ff283cf761ccd99631323ee1754856cef51ad154ca0afb9dfa", "eaba56c36fb07483fcbc96d74c4da0ab33b9739fb9ff10ea4cc1e1cd32bf23b2"],
  ".trellis/scripts/__init__.py": ["1242be5b972094c2e141aecbe81a4efd478f6534e3d5e28306374e6a18fcf46c"],
  ".trellis/scripts/add_session.py": ["6e406a0a9f32d4a50b1b5ca8115cbd06c359011f0e166c41dc5fab34698a4006", "f61a452ec5f7eece8d7e0f0dd56ce5851166cbc83ca4822e30acbb36eeb5896f"],
  ".trellis/scripts/common/__init__.py": ["3d5e9347141f0296319a5beb29d69ae714c5a474b9078caeb3edd7c5f6562e22", "f258cd873681dc5a4d71db0dd71d10fd78656de55bec96418d6702503c16e87d"],
  ".trellis/scripts/common/active_task.py": ["1dcba0c191bc61c49f873e7da636f7c605e0961f6abf02df2dd7cee6d122785f", "63d5bc308ac4939fde8923775ced2a76125a4dbbd868b23b6c2857bfbace3bbf", "6c88ed40ef7289bca0f6d2ecba0f8b8aef46cd58788080fbeeea88de138a431f"],
  ".trellis/scripts/common/cli_adapter.py": ["5d6bd9d6f5c631e7e792db7dd343351317f9643bc87b73a9a98abd51cefb4307", "803e11bffa01c8d28f06571cdcbc84fb5a4dfb8298cc21ab415ac6894c5f9476", "cd844d1e84b1a09b373b3a7609e4d5606ee9d4825154c002cc9bb3f54c8e2fb9"],
  ".trellis/scripts/common/config.py": ["19ca86402c076229d5bdc13d82cbbd794a9affd439c92f5380ba30830ff9de51", "25c5a53ad20d6909be5209222e4208a84528805316a4d78350529459a364edb1", "9a042d6f0e25a33a567510760e87c1e389af14a41faf1daeb1190a00f3df7f5e"],
  ".trellis/scripts/common/developer.py": ["a0f61bb58063e2f4cb357bcb2c22fd5a6f1241286398beaa7130b2a8994a4afa", "f5f833123abe68890171b4da825a324216d24913f6b5ad9245afc556424ffd7b"],
  ".trellis/scripts/common/git.py": ["5605b71662e524b47632030d9db9245121a5cba85b5521eeb524ed464d840ff5", "e14817be7de122d3a106f509c2825aeb9669d962ba73ba241642d2931cfdf1d6"],
  ".trellis/scripts/common/git_context.py": ["be0c68d4b566319484cf95a3ca6d6dee18e00f040cecadea6a98f10dc445f967", "fa30ced454f1a91ffc9f8b2abeb32225e3447cbdc90bad783797374eba07265d"],
  ".trellis/scripts/common/io.py": ["5dd8b9e297125ff58543a9bd4790c03ae1aca1d37b9e2ca60c4ffb47601c1cbb", "6480b181f2bc505323b28ed7a66963d7b7edc96251e83b4c8e7a45907cc721c8"],
  ".trellis/scripts/common/log.py": ["471df6895cfac80f995edebbf9974f6b7440634b7a688f28b8331c868bc0f3cf"],
  ".trellis/scripts/common/packages_context.py": ["efe158d7c99c2268851d0216fbb08de22836e418a8dbeb73575b8cc249eed7b7"],
  ".trellis/scripts/common/paths.py": ["05898ef136cc7c4d861b05fbf2b16d53ddd3e6f311a231d4fcfcb81bde7c45ee", "d8586d4d3f9bb2dd46b7f11b0f038b5340d283f41b6fa2c76bb8235c13bbb0b7", "f4ec61e31a4f3840b589181e702caade4e40b6bb428ff87397dcb7337d032cc8"],
  ".trellis/scripts/common/safe_commit.py": ["262ad740552279fe6ec6a2a9865b2965ce2448577cf973a4d702dfe2f5f91f04", "8789bff4b30a9065469210f2efab3f59f03dddd77bef4e4b6a5bb641f93539f4"],
  ".trellis/scripts/common/session_context.py": ["3379ef1766e4e5ca77cbb7c040dbba3883fcca2548580299e3b38dbf22f4f7d5", "c91cf213025e5e4ad2f56bb6f570ef43d35430fc8a863be311d3e5f8f32ef652"],
  ".trellis/scripts/common/task_context.py": ["1c16a7fa82d363010d0d0ebdc038296ae1552bf6e90214787d707f49567bc159", "245e654713e6030f9e7b5cee474efc06343ecc0d7f66f6455098874239355ce3"],
  ".trellis/scripts/common/task_queue.py": ["0be61f713462b1fe4574927c82fc4704e678afe72dcb9813543aedf2f9e9e0c5"],
  ".trellis/scripts/common/task_store.py": ["73b0e07345f282986f7dfdd6760caa64d4bd6dbff41e8a624d71853260c7f828", "cca4851c948df4a7d8dac38c465dce0d6b15a171001adab8dfef011ad66e02e5", "dd6d79c93437d56bfe1e3a641bba0e9c2d064167a834ecf03228ff808cd704e1"],
  ".trellis/scripts/common/task_utils.py": ["35f544317a95e98d05fe089794071482175739e8c1f3b3b0228dae48602ffe90", "f5ef4af87ba3e11d8b19630c0c96d009de1811fc9be56c2027a9c96e21ed103e"],
  ".trellis/scripts/common/tasks.py": ["4436a8b0b53c270a35989e26d9dbd92669408c6562d88c02083a404562da85fe", "87aca6b73ec4524450cfff8e2ae561b1f2e53bd62a185f036a7a2d484d90c8a2"],
  ".trellis/scripts/common/trellis_config.py": ["0839dcf90ebbd77712c276930a89335b3313927051650c91d220fb51ca2a6a3c", "dbffc8c1287f0b6a0a5c4ab701609e08116fdaa0202efcd553ddc77992c675dc", "f1fc705ec463b0b9c163672dc9e50f10d29da967775a1900429205f7c4fcb51c"],
  ".trellis/scripts/common/types.py": ["9962081cc2608fb9d1deb32c6880e336f62cdca6b338e7ae813304701e155ee9"],
  ".trellis/scripts/common/workflow_phase.py": ["146b69c1ec0e628aeb720d3e34d8333f16050225037fe4233da9bbc4d4ac99c1", "2b260f4a7770e9c3223129836716bd8e2c0f0568acd682224a57415bc1dc726b", "f1a833f6b5e82fbd8a6061dfd55f3a819eff0ee6621062894b721d212533e53a"],
  ".trellis/scripts/get_context.py": ["ca5bf9e90bdb1d75d3de182b95f820f9d108ab28793d29097b24fd71315adcf5"],
  ".trellis/scripts/init_developer.py": ["f9e6c0d882406e81c8cd6b1c5abb204b0befc0069ff89cf650cd536a80f8c60e"],
  ".trellis/scripts/task.py": ["04893c196dede59654e9042ffc066a1052297ba59128f089f7d121193aaa0f85", "40abdd46f5c2b6837610429a38eef50f1fc783fb1852dc4f52a891205e42ab04", "b415e0a2dbc9e8cba1ada0c7997999aaaaea0eec96d3419db640830e88e84cfe"],
  ".trellis/workflow.md": ["e48724fab6612618a4dd517a969c7256b0cb8841fa1a7449435660ff916a9771", "eb4508a4f6792f3d53705c1f9e7d21807dabd774543bd7b01f56372a704f6ad0", "f4b8a6f89017f62071986d6d36cc32c4c7f01fe6f023f0fd9311eddc57d8c94f"],
};

// Trellis omits spec from its manifest. Earlier mini migrations removed the
// manifest but left some host files. Only retire exact path + LF content
// matches from trellis init (0.5.19, 0.6.17, 0.7.0-beta.4). For indexes the
// length identifies the original prefix so appended project notes survive.
// prettier-ignore
export const originals: [string, string, number?][] = [
  [".trellis/spec/backend/database-guidelines.md", "fa04a37014f16acc116e095d97ab02937cc06a0e120c4b96c3b5702f38fb06cb"],
  [".trellis/spec/backend/directory-structure.md", "57edf3199e6baca66a782280a52083ef5d8b65ab3c6b436d7efd92410a3f94cc"],
  [".trellis/spec/backend/error-handling.md", "f6b4145a8fcdfd8f0006bec6dd9c9b4a7fa69a7bd5f6e0c851dee5db39ea7273"],
  [".trellis/spec/backend/index.md", "e9bbbfbc8141430a8312438a4a360f8b51d9e3bb54c5f08c1a4ca7b51e7fa130", 1223],
  [".trellis/spec/backend/logging-guidelines.md", "03a0398c3480af11a5cecf68c025d505b0090f38ede899b78bd85d6ff97752c4"],
  [".trellis/spec/backend/quality-guidelines.md", "262fa49d9c4bd29b8490edd0c11ddb8f7e23fd2eb4418c8a388e176aab550357"],
  [".trellis/spec/frontend/component-guidelines.md", "7ca6ea4f9305a8267b7570505f9ebf6030bb5911cbe3f2a135cfb7ebd402805b"],
  [".trellis/spec/frontend/directory-structure.md", "731713ac66d21f383bb49fb19d30888aa8db9e50acb5c77329fa4b98546cd7bc"],
  [".trellis/spec/frontend/hook-guidelines.md", "49801cb1eb7c779e9b01cdeabcd47dd0bc12be018405fc248646cf8a829aaf6c"],
  [".trellis/spec/frontend/index.md", "adc1694bfef9c77bc01cec36589d9f05a97178cc5d5d965bdf324a555048ceb7", 1318],
  [".trellis/spec/frontend/quality-guidelines.md", "ac5a4da858d93492cbb4c721b164850b625f38696905e463e8feb5968eae78bc"],
  [".trellis/spec/frontend/state-management.md", "a007d40daba4db27f1fcfad8d6192d5de2cd385f4bbbd0161a39a3e4c0dd6c1b"],
  [".trellis/spec/frontend/type-safety.md", "1ced8d3ea4f5e6e63599a5a606db52fa86b3973046db57d550ed2964a8d4c40f"],
  [".trellis/spec/guides/code-reuse-thinking-guide.md", "384a39773b375d2e690c90d0760508d2d423b98e05a8cd6a2b57914cb6357180"],
  [".trellis/spec/guides/code-reuse-thinking-guide.md", "86fd10dc10916c00309714aa2275234f01b0ad40d21a485d43b3422e7ca79397"],
  [".trellis/spec/guides/cross-layer-thinking-guide.md", "1f767a2564a58abbcf04cc94679546f3129fe518be8f674f55f8c57fe735a948"],
  [".trellis/spec/guides/cross-layer-thinking-guide.md", "4c54130c02a7b8bc43f9a012e0837f798f43e2d137d6bc6d7498d2adb0bac3f4"],
  [".trellis/spec/guides/index.md", "c41ea8dd33dc9ae01b376f2bf66c6b2f80e699d84a895ca87d55c7a44368d2d5", 2333],
  [".trellis/spec/guides/index.md", "aa45e5d0f245aae0b34677b121f7d083620308b4b87cda929bd134c77d1f61fd", 3652],
  [".cursor/skills/trellis-spec-bootstarp/references/mcp-setup.md", "df542fc8f279edd38046d26a7c8151804b708f57b24d4aa2733cea587a88c65e"],
  [".cursor/skills/trellis-spec-bootstarp/references/repository-analysis.md", "0dae98d774f6e34559b9f3442888ac43e3a8af110c37cbefc49ce256986858b6"],
  [".cursor/skills/trellis-spec-bootstarp/references/spec-task-planning.md", "ef493d028c3b0807a8a534bb71fb92a68129f273db763ad27ceb464a522e799d"],
  [".cursor/skills/trellis-spec-bootstarp/references/spec-writing.md", "e9800fe9ed4a4cd87062ea1829cf2caa8d170ec15e141678a6a30e74c497f47d"],
  [".cursor/skills/trellis-spec-bootstarp/SKILL.md", "81f400092b21392161e7d9dfa9111c9be36c81bc8641d252ed28e08373449ac0"],
  [".agent/workflows/continue.md", "c7b85851515ccc8047572ee78768d6fccb414ac71d80712eef6df7b11f8d6280"],
  [".agent/workflows/continue.md", "acab386e55b35217d42eae6ecb5fcafae22caeb6779cd9cb1f28435371918d8c"],
  [".trellis/agents/check.md", "edb4f57361407249a53bf5998ebf91c40d2b969e826a2c5e1b4e813a08bcb175"],
  [".trellis/agents/implement.md", "66e25ad046c94869442834bc3cdfbd5a9a7412d3ff54561d64d2886552c27e87"],
  [".opencode/hooks/inject-spec-context.py", "4df3945be18163afe066ec3061d8b95a687f676e3a80dbf0aada4dec8c339f90"],
];
