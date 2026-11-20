const anatomyStyle=document.createElement('link');
anatomyStyle.rel='stylesheet';
anatomyStyle.href='anatomy.css';
document.head.append(anatomyStyle);

const realScript=document.createElement('script');
realScript.src='realmodel.js';
document.body.append(realScript);

const maintenanceScript=document.createElement('script');
maintenanceScript.src='maintenance.js';
document.body.append(maintenanceScript);

const foodLibraryScript=document.createElement('script');
foodLibraryScript.src='food-library.js';
document.body.append(foodLibraryScript);
