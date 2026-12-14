resource "azurerm_role_assignment" "acr_pull" {
  scope                = var.acr_id
  role_definition_name = "AcrPull"
  principal_id         = var.principal_id
}

# Scoped to each secret rather than the vault, so the identity can't read any other secret.
resource "azurerm_role_assignment" "secret" {
  for_each             = toset(var.secret_names)
  scope                = "${var.key_vault_id}/secrets/${each.value}"
  role_definition_name = "Key Vault Secrets User"
  principal_id         = var.principal_id
}
