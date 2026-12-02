resource "azurerm_container_app" "this" {
  name                         = var.name
  resource_group_name          = var.resource_group_name
  container_app_environment_id = var.container_app_environment_id
  revision_mode                = "Single"
  workload_profile_name        = "Consumption"

  identity {
    type         = "UserAssigned"
    identity_ids = [var.identity_id]
  }

  registry {
    server   = var.registry_server
    identity = var.identity_id
  }

  # Values stay in Key Vault; the app only stores a reference to them.
  dynamic "secret" {
    for_each = var.key_vault_secrets
    content {
      name                = secret.key
      key_vault_secret_id = secret.value
      identity            = var.identity_id
    }
  }

  ingress {
    external_enabled = var.external_enabled
    target_port      = var.target_port

    traffic_weight {
      latest_revision = true
      percentage      = 100
    }
  }

  template {
    min_replicas = var.schedule == null ? 1 : 0
    max_replicas = 1

    # No HTTP rule, so requests outside the window don't wake the app.
    dynamic "custom_scale_rule" {
      for_each = var.schedule == null ? [] : [var.schedule]
      content {
        name             = "working-hours"
        custom_rule_type = "cron"
        metadata = {
          timezone        = custom_scale_rule.value.timezone
          start           = custom_scale_rule.value.start
          end             = custom_scale_rule.value.end
          desiredReplicas = "1"
        }
      }
    }

    container {
      name   = var.name
      image  = var.image
      cpu    = var.cpu
      memory = var.memory

      dynamic "env" {
        for_each = var.env
        content {
          name  = env.key
          value = env.value
        }
      }

      dynamic "env" {
        for_each = var.secret_env
        content {
          name        = env.key
          secret_name = env.value
        }
      }

      # Liveness and readiness wait until this passes. 60 x 5s = 5 minutes covers the
      # worst-case database wait (~2 minutes), migrations and seeding before app.listen.
      dynamic "startup_probe" {
        for_each = var.health_probe_path == null ? [] : [1]
        content {
          transport               = "HTTP"
          port                    = var.target_port
          path                    = var.health_probe_path
          interval_seconds        = 5
          timeout                 = 3
          failure_count_threshold = 60
        }
      }

      # Restarts the container if it stops responding.
      dynamic "liveness_probe" {
        for_each = var.health_probe_path == null ? [] : [1]
        content {
          transport               = "HTTP"
          port                    = var.target_port
          path                    = var.health_probe_path
          interval_seconds        = 10
          timeout                 = 5
          failure_count_threshold = 3
        }
      }

      # Holds back traffic until the container responds.
      dynamic "readiness_probe" {
        for_each = var.health_probe_path == null ? [] : [1]
        content {
          transport               = "HTTP"
          port                    = var.target_port
          path                    = var.health_probe_path
          interval_seconds        = 5
          timeout                 = 3
          failure_count_threshold = 3
          success_count_threshold = 1
        }
      }
    }

    dynamic "volume" {
      for_each = var.postgres_enabled ? [1] : []
      content {
        name         = "postgres-data"
        storage_type = "EmptyDir"
      }
    }

    dynamic "container" {
      for_each = var.postgres_enabled ? [1] : []
      content {
        name   = "postgres"
        image  = "docker.io/library/postgres:17-alpine"
        cpu    = 0.25
        memory = "0.5Gi"

        volume_mounts {
          name = "postgres-data"
          path = "/var/lib/postgresql/data"
        }

        env {
          name  = "POSTGRES_USER"
          value = "appuser"
        }

        env {
          name  = "POSTGRES_DB"
          value = "app_dev"
        }

        env {
          name        = "POSTGRES_PASSWORD"
          secret_name = "db-admin-password"
        }
      }
    }
  }
}
