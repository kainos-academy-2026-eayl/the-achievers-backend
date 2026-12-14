variable "principal_id" {
  description = "Principal ID of the app's managed identity."
  type        = string
}

variable "acr_id" {
  description = "ID of the container registry the app pulls images from."
  type        = string
}

variable "key_vault_id" {
  type = string
}

variable "secret_names" {
  description = "Names of the only Key Vault secrets this identity may read."
  type        = list(string)
}
