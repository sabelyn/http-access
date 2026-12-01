# HTTP Access

This is a simple REST client meant for testing HTTP/S endpoints with JSON payloads.

Most importantly, it is accessible to screen reader users, unlike the popular tools (at the time this was originally built, back in 2020-2021).

## Usage

This app is very much a work in progress, but can be used to make JSON GET, POST, PUT, PATCH, DELETE, HEAD, and OPTIONS requests.

### Quick Start

With Node 24.5 or newer installed, run:

	npx http-access

This starts the app on local port 4780 and opens it in your browser. Press Ctrl+C in the terminal to stop it. To use another port, add `--port` and a number. To keep the browser from opening, add `--no-open`.

### Run from a Clone

#### Requirements

You must have Node 24.5 or newer installed along with [pnpm](https://pnpm.io/installation). These instructions also assume you have Git installed, but if not, you can ignore the cloning step and simply download the .zip and extract it.

#### Install and Run Locally

1. Click the "Code" button on this repo and click "Copy" to copy the URL
2. Open your chosen command prompt and navigate to wherever you want this app to live
3. Clone the repository:
		
		git clone <paste the url here without the angle brackets>
		
4. Run the following series of commands to install all necessary dependencies (the install bits might take a while):
		
		cd http-access
		pnpm install
		
5. Lastly, you'll need to build the app and start the server:
		
		pnpm build
		pnpm start
		
6. Now you'll have the app running on local port 4780, and it should open in your browser. If it doesn't, navigate to <http://localhost:4780/>

And that's it! You should be able to test your locally run servers from this local version of the app. From now on, all you'll need to do is navigate to the http-access folder and run `pnpm start` to boot it up.

#### Self-signed Certificates

HTTP Access trusts the certificates your operating system trusts. To test an HTTPS server with a self-signed certificate, install the certificate in your system's certificate store or set `NODE_EXTRA_CA_CERTS` to its file, then restart HTTP Access.

## But, why?

I am a blind programmer, and while there are a few new options available (Yaak has been the most accessible for me so far), back when I was learning NodeJs and starting my career, clients like Postman and Hopscotch.io were simply not accessible to screen reader users. I built this so I could test APIs - both external and my own. Now, it's more of a portfolio piece that I've worked with Claude Code to update, but it does still work as a super simple option if you don't want all the fancy extras of the bigger clients.

## Happy Coding!
