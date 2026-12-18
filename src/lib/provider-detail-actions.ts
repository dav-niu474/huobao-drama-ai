export function providerDetailActions(input: { hasKey: boolean; configured: boolean; baseUrl: string; custom: boolean; saving?: boolean; testing?: boolean; discovering?: boolean }) {
  const keyOk = input.hasKey || input.configured
  const urlOk = Boolean(input.baseUrl.trim())
  const ready = keyOk && urlOk
  return {
    canSave: ready && !input.saving,
    canTest: ready && !input.testing,
    canDiscover: input.hasKey && urlOk && !input.discovering,
    hint: !input.hasKey && !input.configured ? '填 API Key 后即可测试、拉取模型和保存，模型可拉取后勾选，也可保存后补' :
      !urlOk ? '请填写 Base URL' :
      !input.hasKey && input.configured ? '重新填 Key 后可拉取最新模型' : '',
  }
}
