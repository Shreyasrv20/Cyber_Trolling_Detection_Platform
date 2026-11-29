const axios = require('axios');

const adapters = {
  twitter: {
    async getProfile(conn) {
      const { data } = await axios.get('https://api.twitter.com/2/users/me', {
        params: { 'user.fields': 'profile_image_url,public_metrics,username' },
        headers: { Authorization: `Bearer ${conn.accessToken}` },
      });
      return {
        id: data.data.id,
        name: data.data.name,
        handle: `@${data.data.username}`,
        avatar: data.data.profile_image_url,
        followers: data.data.public_metrics?.followers_count || 0,
      };
    },
    async fetchFeedItems(conn) {
      const profile = await this.getProfile(conn);
      const { data } = await axios.get(`https://api.twitter.com/2/users/${profile.id}/mentions`, {
        params: { max_results: 15, 'tweet.fields': 'created_at,author_id,text' },
        headers: { Authorization: `Bearer ${conn.accessToken}` },
      });
      return (data.data || []).map((t) => ({
        itemId: t.id,
        platform: 'twitter',
        author: t.author_id,
        text: t.text,
        createdAt: t.created_at,
      }));
    },
  },

  facebook: {
    async getProfile(conn) {
      const { data } = await axios.get('https://graph.facebook.com/v21.0/me', {
        params: { fields: 'id,name,picture,accounts{id,name,access_token,fan_count}', access_token: conn.accessToken },
      });
      const pages = data.accounts?.data || [];
      return {
        id: data.id,
        name: data.name,
        avatar: data.picture?.data?.url,
        followers: pages.reduce((sum, p) => sum + (p.fan_count || 0), 0),
        pages,
      };
    },
    async fetchFeedItems(conn) {
      const profile = await this.getProfile(conn);
      const page = profile.pages[0];
      if (!page) return [];
      const { data } = await axios.get(`https://graph.facebook.com/v21.0/${page.id}/feed`, {
        params: { fields: 'id,message,created_time,comments{id,message,from,created_time}', limit: 10, access_token: page.access_token },
      });
      const items = [];
      for (const post of data.data || []) {
        if (post.message) {
          items.push({ itemId: post.id, platform: 'facebook', author: page.name, text: post.message, createdAt: post.created_time });
        }
        for (const c of post.comments?.data || []) {
          items.push({ itemId: c.id, platform: 'facebook', author: c.from?.name || 'User', text: c.message, createdAt: c.created_time });
        }
      }
      return items;
    },
  },

  instagram: {
    async getProfile(conn) {
      const { data } = await axios.get('https://graph.facebook.com/v21.0/me/accounts', {
        params: {
          fields: 'id,name,instagram_business_account{id,username,name,profile_picture_url,followers_count}',
          access_token: conn.accessToken,
        },
      });
      const igAccount = data.data?.find((p) => p.instagram_business_account)?.instagram_business_account;
      if (!igAccount) throw new Error('No Instagram Business/Creator account linked to your Facebook Pages.');
      return {
        id: igAccount.id,
        name: igAccount.name,
        handle: `@${igAccount.username}`,
        avatar: igAccount.profile_picture_url,
        followers: igAccount.followers_count || 0,
      };
    },
    async fetchFeedItems(conn) {
      const ig = await this.getProfile(conn);
      const { data } = await axios.get(`https://graph.facebook.com/v21.0/${ig.id}/media`, {
        params: { fields: 'id,caption,timestamp,comments{id,text,username,timestamp}', limit: 10, access_token: conn.accessToken },
      });
      const items = [];
      for (const m of data.data || []) {
        for (const c of m.comments?.data || []) {
          items.push({ itemId: c.id, platform: 'instagram', author: `@${c.username}`, text: c.text, createdAt: c.timestamp });
        }
      }
      return items;
    },
  },

  threads: {
    async getProfile(conn) {
      const { data } = await axios.get('https://graph.threads.net/v1.0/me', {
        params: { fields: 'id,username,name,threads_profile_picture_url', access_token: conn.accessToken },
      });
      return {
        id: data.id,
        name: data.name || data.username,
        handle: `@${data.username}`,
        avatar: data.threads_profile_picture_url,
        followers: 0,
      };
    },
    async fetchFeedItems(conn) {
      const { data } = await axios.get('https://graph.threads.net/v1.0/me/threads', {
        params: { fields: 'id,text,username,timestamp', limit: 15, access_token: conn.accessToken },
      });
      return (data.data || []).map((t) => ({
        itemId: t.id,
        platform: 'threads',
        author: `@${t.username || 'user'}`,
        text: t.text || '',
        createdAt: t.timestamp,
      }));
    },
  },

  linkedin: {
    async getProfile(conn) {
      const { data } = await axios.get('https://api.linkedin.com/v2/userinfo', {
        headers: { Authorization: `Bearer ${conn.accessToken}` },
      });
      return { id: data.sub, name: data.name, email: data.email, avatar: data.picture, followers: 0 };
    },
  },

  youtube: {
    async getProfile(conn) {
      const { data } = await axios.get('https://www.googleapis.com/youtube/v3/channels', {
        params: { part: 'snippet,statistics', mine: true },
        headers: { Authorization: `Bearer ${conn.accessToken}` },
      });
      const channel = data.items?.[0];
      if (!channel) throw new Error('No YouTube channel found on this Google account.');
      return {
        id: channel.id,
        name: channel.snippet.title,
        avatar: channel.snippet.thumbnails?.default?.url,
        followers: Number(channel.statistics?.subscriberCount || 0),
      };
    },
    async fetchFeedItems(conn) {
      const profile = await this.getProfile(conn);
      const { data } = await axios.get('https://www.googleapis.com/youtube/v3/commentThreads', {
        params: { part: 'snippet', allThreadsRelatedToChannelId: profile.id, maxResults: 20 },
        headers: { Authorization: `Bearer ${conn.accessToken}` },
      });
      return (data.items || []).map((item) => {
        const s = item.snippet.topLevelComment.snippet;
        return {
          itemId: item.id,
          platform: 'youtube',
          author: s.authorDisplayName,
          text: s.textOriginal,
          createdAt: s.publishedAt,
        };
      });
    },
  },

  tiktok: {
    async getProfile(conn) {
      const { data } = await axios.get('https://open.tiktokapis.com/v2/user/info/', {
        params: { fields: 'open_id,avatar_url,display_name,follower_count' },
        headers: { Authorization: `Bearer ${conn.accessToken}` },
      });
      const user = data.data?.user || {};
      return { id: user.open_id, name: user.display_name, avatar: user.avatar_url, followers: user.follower_count || 0 };
    },
  },

  reddit: {
    async getProfile(conn) {
      const { data } = await axios.get('https://oauth.reddit.com/api/v1/me', {
        headers: { Authorization: `Bearer ${conn.accessToken}`, 'User-Agent': 'CyberTrollingDetectionPlatform/1.0.0' },
      });
      return { id: data.id, name: data.name, handle: `u/${data.name}`, followers: data.total_karma || 0 };
    },
    async fetchFeedItems(conn) {
      const { data } = await axios.get('https://oauth.reddit.com/message/inbox', {
        params: { limit: 20 },
        headers: { Authorization: `Bearer ${conn.accessToken}`, 'User-Agent': 'CyberTrollingDetectionPlatform/1.0.0' },
      });
      return (data.data?.children || []).map((c) => ({
        itemId: c.data.id,
        platform: 'reddit',
        author: `u/${c.data.author}`,
        text: `${c.data.subject || ''} ${c.data.body || ''}`.trim(),
        createdAt: new Date(c.data.created_utc * 1000).toISOString(),
      }));
    },
  },

  pinterest: {
    async getProfile(conn) {
      const { data } = await axios.get('https://api.pinterest.com/v5/user_account', {
        headers: { Authorization: `Bearer ${conn.accessToken}` },
      });
      return {
        id: data.username,
        name: data.business_name || data.username,
        handle: `@${data.username}`,
        avatar: data.profile_image,
        followers: data.follower_count || 0,
      };
    },
  },

  discord: {
    async getProfile(conn) {
      const { data } = await axios.get('https://discord.com/api/users/@me', {
        headers: { Authorization: `Bearer ${conn.accessToken}` },
      });
      return { id: data.id, name: data.global_name || data.username, handle: `@${data.username}`, followers: 0 };
    },
  },
};

module.exports = { adapters };
