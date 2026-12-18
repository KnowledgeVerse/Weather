/* Extracted Weather Intelligence DOMContentLoaded initializer from Bihar.html */
document.addEventListener('DOMContentLoaded', function() {
  if (window.map) {
    if (typeof WeatherGridRenderer !== 'undefined') WeatherGridRenderer.init(window.map);
    if (typeof WeatherLayerController !== 'undefined') WeatherLayerController.init();
    if (typeof WeatherXAQIEngine !== 'undefined') WeatherXAQIEngine.init(window.map);
  } else {
    var waitMap = setInterval(function() {
      if (window.map) {
        clearInterval(waitMap);
        if (typeof WeatherGridRenderer !== 'undefined') WeatherGridRenderer.init(window.map);
        if (typeof WeatherLayerController !== 'undefined') WeatherLayerController.init();
        if (typeof WeatherXAQIEngine !== 'undefined') WeatherXAQIEngine.init(window.map);
      }
    }, 200);
  }
});
