environment = "dev"
location    = "uksouth"
acr_name    = "acraiacademy26"

# Dev shuts down overnight and at weekends to save cost.
app_schedule = {
  start    = "0 8 * * 1-5"
  end      = "0 19 * * 1-5"
  timezone = "Europe/London"
}
