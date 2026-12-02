resource "azurerm_application_insights_workbook" "this" {
  # Workbook names must be GUIDs; derive a stable one so re-applies don't recreate it.
  name                = uuidv5("url", "${var.resource_group_name}/${var.display_name}")
  resource_group_name = var.resource_group_name
  location            = var.location
  display_name        = var.display_name
  # Azure lower-cases this on read, so normalise it to avoid a perpetual diff.
  source_id = lower(var.log_analytics_workspace_id)

  data_json = templatefile("${path.module}/workbook.json.tftpl", {
    workspace_id = var.log_analytics_workspace_id
  })
}
